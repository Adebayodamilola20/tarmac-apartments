import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { money } from "./lib/money";
import { addDays, lagosToday } from "./lib/stay";

const monthStart = (day: string) => Date.parse(day.slice(0, 8) + "01T00:00:00+01:00");

// Owed, latest payments, and caution deposits held. The app never holds money: these are records.
export const page = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager"]);
    const day = lagosToday();
    const live = [
      ...(await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect()),
      ...(await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect()),
      ...(await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "out")).collect()),
    ];
    const owed = [];
    for (const r of live) {
      if (r.status === "booked" && r.from > addDays(day, 1)) continue; // only due soon
      const m = await money(ctx, r);
      if (m.balance <= 0) continue;
      const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
      owed.push({ _id: r._id, ref: r.ref, guest: g?.name ?? "", apt: a?.name ?? "", total: m.total, paid: m.paid, balance: m.balance });
    }
    const recentPays = await ctx.db.query("payments").withIndex("by_at").order("desc").take(15);
    const recent = await Promise.all(recentPays.map(async (p) => {
      const r = await ctx.db.get(p.resId);
      const g = r ? await ctx.db.get(r.guestId) : null;
      return { _id: p._id, ref: r?.ref ?? "", guest: g?.name ?? "", amount: p.amount, method: p.method, at: p.at };
    }));
    const held = [];
    for (const r of live.filter((x) => x.cautionState === "held")) {
      const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
      held.push({ _id: r._id, guest: g?.name ?? "", apt: a?.name ?? "", amount: r.caution });
    }
    const month = (await ctx.db.query("payments").withIndex("by_at", (q) => q.gte("at", monthStart(day))).collect()).reduce((s, p) => s + p.amount, 0);
    return { owed, recent, held, month };
  },
});
