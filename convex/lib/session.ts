import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export type Role = Doc<"staff">["role"];

const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

export const sha256 = async (s: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

export const randomHex = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

const PBKDF2_ITERATIONS = 210_000;

export const hashPassword = async (password: string, salt: string) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return hex(bits);
};

// Constant-time compare so a wrong password takes as long as a nearly-right one.
export const sameHex = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

export const SESSION_DAYS = 30;

export async function staffForToken(ctx: QueryCtx, token: string) {
  if (!token) return null;
  const tokenHash = await sha256(token);
  const s = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (!s || s.expiresAt < Date.now()) return null;
  const staff = await ctx.db.get(s.staffId);
  if (!staff || !staff.active) return null;
  return staff;
}

// Every function that touches the business calls this first. Roles are checked here,
// on the server, not just hidden in the screens.
export async function requireStaff(ctx: QueryCtx, token: string, roles?: Role[]) {
  const staff = await staffForToken(ctx, token);
  if (!staff) throw new ConvexError("Please sign in again.");
  // The Director can see and do everything the Operations Manager can.
  const allowed = !roles || roles.includes(staff.role) || (staff.role === "director" && roles.includes("manager"));
  if (!allowed) throw new ConvexError("Your account doesn't have access to this.");
  return staff;
}
