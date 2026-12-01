import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { isDay, lagosToday } from "./lib/stay";
import { logActivity, N, queueMessage, settingsOf } from "./lib/money";

// Tarmac's expense categories (docs/REQUIREMENTS.md, item 13).
export const CATEGORIES = ["Utilities", "Diesel", "Housekeeping", "Laundry", "Maintenance", "Staff", "Security", "Guest supplies", "Administration"];

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const s = await settingsOf(ctx);
    const es = await ctx.db.query("expenses").collect();
    const rows = await Promise.all(es.sort((a, b) => b.day.localeCompare(a.day) || b._creationTime - a._creationTime).map(async (e) => ({
      _id: e._id, cat: e.cat, what: e.what, amount: e.amount, day: e.day, status: e.status, by: (await ctx.db.get(e.by))?.name ?? "",
    })));
    const month = lagosToday().slice(0, 7);
    return {
      rows, limit: s.approvalLimit, categories: CATEGORIES,
      monthTotal: rows.filter((e) => e.day.startsWith(month) && e.status === "approved").reduce((t, e) => t + e.amount, 0),
    };
  },
});

export const add = mutation({
  args: { token: v.string(), cat: v.string(), what: v.string(), amount: v.number(), day: v.string() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    if (!CATEGORIES.includes(a.cat)) throw new ConvexError("Pick a category.");
    if (!a.what.trim()) throw new ConvexError("Say what the expense was for.");
    if (!Number.isInteger(a.amount) || a.amount <= 0) throw new ConvexError("Enter the amount.");
    if (!isDay(a.day) || a.day > lagosToday()) throw new ConvexError("Pick the date it was spent (today or earlier).");
    const s = await settingsOf(ctx);
    // The Director is the approver, so his own expenses count straight away.
    const status = me.role === "director" || a.amount <= s.approvalLimit ? "approved" : "pending";
    await ctx.db.insert("expenses", { cat: a.cat, what: a.what.trim(), amount: a.amount, day: a.day, status, by: me._id });
    if (status === "pending") await queueMessage(ctx, "Director", `Approval needed: ${a.what.trim()}, ${N(a.amount)} (${a.cat}).`);
    await logActivity(ctx, me._id, `Added expense: ${a.what.trim()} ${N(a.amount)}`);
    return { status };
  },
});

export const decide = mutation({
  args: { token: v.string(), expenseId: v.id("expenses"), approve: v.boolean() },
  handler: async (ctx, { token, expenseId, approve }) => {
    const me = await requireStaff(ctx, token, ["director"]);
    const e = await ctx.db.get(expenseId);
    if (!e || e.status !== "pending") throw new ConvexError("That expense isn't waiting for approval.");
    await ctx.db.patch(expenseId, { status: approve ? "approved" : "rejected" });
    await logActivity(ctx, me._id, `${approve ? "Approved" : "Rejected"} ${e.what} ${N(e.amount)}`);
    return { what: e.what, amount: e.amount };
  },
});
