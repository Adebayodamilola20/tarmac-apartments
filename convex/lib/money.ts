import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { lagosHour, lagosToday, TEST_PHONE } from "./stay";

// Money for one booking, worked out the same way everywhere.
export async function money(ctx: QueryCtx, r: Doc<"reservations">) {
  const pays = await ctx.db.query("payments").withIndex("by_res", (q) => q.eq("resId", r._id)).collect();
  const total = r.price + r.extra;
  const paid = pays.reduce((s, p) => s + p.amount, 0);
  const balance = r.status === "cancelled" ? 0 : Math.max(0, total - paid);
  return { total, paid, balance, pays };
}

// Guest still checked in after 12:00 noon on their check-out day (or later).
export const isOverdue = (r: { status: string; to: string }, now = Date.now()) =>
  r.status === "in" && (r.to < lagosToday(now) || (r.to === lagosToday(now) && lagosHour(now) >= 12));

export async function settingsOf(ctx: QueryCtx) {
  const s = await ctx.db.query("settings").first();
  if (!s) throw new Error("Settings missing. Run `npx convex run seed:run`.");
  return s;
}

// Every message goes to the outbox. In test mode the phone is always the test number.
export async function queueMessage(ctx: MutationCtx, to: string, text: string) {
  await ctx.db.insert("messages", { to, phone: TEST_PHONE, text, at: Date.now(), status: "queued" });
}

export async function logActivity(ctx: MutationCtx, staffId: Id<"staff">, text: string) {
  await ctx.db.insert("activity", { staffId, text, at: Date.now() });
}

export const N = (n: number) => (n < 0 ? "−" : "") + "₦" + Math.abs(Math.round(n)).toLocaleString("en-NG");
export const fd = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const firstName = (n: string) => n.split(" ")[0];

// Checklists from Tarmac's own recommendations (docs/REQUIREMENTS.md, item 9).
export const CHECKOUT_LIST = [
  "Change bed sheets and pillowcases",
  "Clean and disinfect the bathroom",
  "Clean the kitchen and appliances",
  "Clean floors and surfaces",
  "Dust furniture and fittings",
  "Remove rubbish",
  "Replace toiletries and consumables",
  "Check towels and linen",
  "Check for damage or missing items",
];
export const DAILY_LIST = [
  "Make the beds",
  "Clean the bathroom",
  "Empty rubbish bins",
  "Replace towels and toiletries",
  "Wipe visible surfaces",
];
