import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalAction, internalMutation, internalQuery, mutation, query, type ActionCtx } from "./_generated/server";
import { role } from "./schema";
import { hashPassword, randomHex, requireStaff, sameHex, SESSION_DAYS, sha256, staffForToken, type Role } from "./lib/session";

const MAX_TRIES = 5;
const LOCK_MINUTES = 15;
const MIN_PASSWORD = 8;

const WRONG = "Wrong email or password.";
const LOCKED = `Too many wrong tries. This account is locked for ${LOCK_MINUTES} minutes.`;

/* ---------- sign in / out ---------- */

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, { email, password: typed }): Promise<{ token: string } | { error: string }> => {
    const password = typed.trim(); // copy-paste often adds a space; passwords never start or end with one
    const s = await ctx.runQuery(internal.auth.byEmail, { email: email.trim().toLowerCase() });
    if (!s || !s.active) {
      await hashPassword(password, "no-such-account"); // same delay as a real check
      return { error: WRONG };
    }
    if (s.lockedUntil && s.lockedUntil > Date.now()) return { error: LOCKED };
    const ok = sameHex(await hashPassword(password, s.salt), s.passwordHash);
    if (!ok) {
      const { locked } = await ctx.runMutation(internal.auth.wrongTry, { staffId: s._id });
      return { error: locked ? LOCKED : WRONG };
    }
    const token = randomHex(32);
    await ctx.runMutation(internal.auth.startSession, { staffId: s._id, tokenHash: await sha256(token) });
    return { token };
  },
});

export const byEmail = internalQuery({
  args: { email: v.string() },
  handler: (ctx, { email }) => ctx.db.query("staff").withIndex("by_email", (q) => q.eq("email", email)).unique(),
});

export const wrongTry = internalMutation({
  args: { staffId: v.id("staff") },
  handler: async (ctx, { staffId }) => {
    const s = await ctx.db.get(staffId);
    if (!s) return { locked: false };
    const tries = s.failedTries + 1;
    if (tries >= MAX_TRIES) {
      await ctx.db.patch(staffId, { failedTries: 0, lockedUntil: Date.now() + LOCK_MINUTES * 60_000 });
      return { locked: true };
    }
    await ctx.db.patch(staffId, { failedTries: tries });
    return { locked: false };
  },
});

export const startSession = internalMutation({
  args: { staffId: v.id("staff"), tokenHash: v.string() },
  handler: async (ctx, { staffId, tokenHash }) => {
    await ctx.db.patch(staffId, { failedTries: 0, lockedUntil: undefined });
    await ctx.db.insert("sessions", { staffId, tokenHash, expiresAt: Date.now() + SESSION_DAYS * 864e5 });
    // Tidy this person's expired sessions.
    const old = await ctx.db.query("sessions").withIndex("by_staff", (q) => q.eq("staffId", staffId)).collect();
    for (const o of old) if (o.expiresAt < Date.now()) await ctx.db.delete(o._id);
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const tokenHash = await sha256(token);
    const s = await ctx.db.query("sessions").withIndex("by_token", (q) => q.eq("tokenHash", tokenHash)).unique();
    if (s) await ctx.db.delete(s._id);
  },
});

// Who is signed in. Returns null instead of throwing, so the app can send them to the sign-in page.
export const me = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const s = await staffForToken(ctx, token);
    return s ? { _id: s._id, name: s.name, role: s.role, title: s.title } : null;
  },
});

/* ---------- staff accounts ---------- */

const staffArgs = { name: v.string(), role, title: v.string(), email: v.string(), password: v.string() };

export const insertStaff = internalMutation({
  args: { name: v.string(), role, title: v.string(), email: v.string(), passwordHash: v.string(), salt: v.string() },
  handler: async (ctx, a): Promise<Id<"staff">> => {
    const taken = await ctx.db.query("staff").withIndex("by_email", (q) => q.eq("email", a.email)).unique();
    if (taken) throw new ConvexError("Someone already uses that email.");
    return await ctx.db.insert("staff", { ...a, failedTries: 0, active: true });
  },
});

async function makeStaff(
  ctx: ActionCtx,
  a: { name: string; role: Role; title: string; email: string; password: string },
): Promise<Id<"staff">> {
  const email = a.email.trim().toLowerCase();
  const name = a.name.trim();
  if (!name) throw new ConvexError("Enter their name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email.");
  const password = a.password.trim();
  if (password.length < MIN_PASSWORD) throw new ConvexError(`The password needs at least ${MIN_PASSWORD} characters.`);
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  return await ctx.runMutation(internal.auth.insertStaff, { name, role: a.role, title: a.title.trim() || a.role, email, passwordHash, salt });
}

// From the command line only. This is how we create the Director and the Operations Manager:
//   npx convex run auth:createStaff '{"name":"…","role":"director","title":"Director","email":"…","password":"…"}'
export const createStaff = internalAction({
  args: staffArgs,
  handler: async (ctx, a): Promise<Id<"staff">> => makeStaff(ctx, a),
});

// From the command line only: set a new password and unlock the account.
//   npx convex run auth:resetPassword '{"email":"…","password":"…"}'
export const resetPassword = internalAction({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, { email, password: typed }) => {
    const password = typed.trim();
    if (password.length < MIN_PASSWORD) throw new ConvexError(`The password needs at least ${MIN_PASSWORD} characters.`);
    const s = await ctx.runQuery(internal.auth.byEmail, { email: email.trim().toLowerCase() });
    if (!s) throw new ConvexError("No account with that email.");
    const salt = randomHex(16);
    await ctx.runMutation(internal.auth.setHash, { staffId: s._id, salt, passwordHash: await hashPassword(password, salt) });
    return "Password changed.";
  },
});

export const setHash = internalMutation({
  args: { staffId: v.id("staff"), salt: v.string(), passwordHash: v.string() },
  handler: async (ctx, { staffId, salt, passwordHash }) => {
    await ctx.db.patch(staffId, { salt, passwordHash, failedTries: 0, lockedUntil: undefined });
    // Sign them out everywhere.
    for (const s of await ctx.db.query("sessions").withIndex("by_staff", (q) => q.eq("staffId", staffId)).collect()) await ctx.db.delete(s._id);
  },
});

// The Operations Manager adds housekeepers and security in Staff & settings.
export const addStaff = action({
  args: { token: v.string(), ...staffArgs },
  handler: async (ctx, { token, ...a }): Promise<Id<"staff">> => {
    const by = await ctx.runQuery(internal.auth.managerFor, { token });
    if (a.role === "director" || a.role === "manager") throw new ConvexError("Only Andril can add a Director or Operations Manager.");
    const id = await makeStaff(ctx, a);
    await ctx.runMutation(internal.auth.logAdd, { by, text: `Added ${a.name.trim()} (${a.title.trim() || a.role})` });
    return id;
  },
});

export const managerFor = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => (await requireStaff(ctx, token, ["manager"]))._id,
});

export const logAdd = internalMutation({
  args: { by: v.id("staff"), text: v.string() },
  handler: async (ctx, { by, text }) => {
    await ctx.db.insert("activity", { staffId: by, text, at: Date.now() });
  },
});

const ACCESS: Record<string, string> = {
  director: "Sees everything, from anywhere. Approves large expenses.",
  manager: "Runs bookings, guests, payments, housekeeping, expenses and reports",
  housekeeper: "Sees only their own cleaning jobs",
  security: "Logs arrivals, departures, visitors, vehicles and incidents",
};

export const listStaff = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const order = ["director", "manager", "housekeeper", "security"];
    const all = await ctx.db.query("staff").collect();
    return all
      .filter((s) => s.active)
      .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || a._creationTime - b._creationTime)
      .map((s) => ({ _id: s._id, name: s.name, role: s.role, title: s.title, email: s.email, access: ACCESS[s.role] }));
  },
});
