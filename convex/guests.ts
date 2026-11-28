import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { money } from "./lib/money";

// Guest records: search, stays and total paid (docs/REQUIREMENTS.md, Guest management).
export const list = query({
  args: { token: v.string(), q: v.string() },
  handler: async (ctx, { token, q }) => {
    await requireStaff(ctx, token, ["manager"]);
    const term = q.trim().toLowerCase(), digits = term.replace(/\D/g, "");
    const all = await ctx.db.query("guests").collect();
    const hits = all.filter((g) => !term || g.name.toLowerCase().includes(term) || (digits && g.phone.replace(/\D/g, "").includes(digits)));
    const rows = await Promise.all(hits.map(async (g) => {
      const rs = (await ctx.db.query("reservations").withIndex("by_guest", (x) => x.eq("guestId", g._id)).collect()).filter((r) => r.status !== "cancelled");
      let spent = 0;
      for (const r of rs) spent += (await money(ctx, r)).paid;
      return { _id: g._id, name: g.name, phone: g.phone, stays: rs.length, spent, last: rs.map((r) => r.from).sort().pop() ?? null };
    }));
    return { total: all.length, rows: rows.sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name)) };
  },
});

export const detail = query({
  args: { token: v.string(), guestId: v.id("guests") },
  handler: async (ctx, { token, guestId }) => {
    await requireStaff(ctx, token, ["manager"]);
    const g = await ctx.db.get(guestId);
    if (!g) return null;
    const rs = await ctx.db.query("reservations").withIndex("by_guest", (x) => x.eq("guestId", g._id)).collect();
    const stays = await Promise.all(rs.sort((a, b) => b.from.localeCompare(a.from)).map(async (r) => {
      const [a, m] = await Promise.all([ctx.db.get(r.aptId), money(ctx, r)]);
      return { _id: r._id, ref: r.ref, from: r.from, to: r.to, status: r.status, source: r.source, apt: a?.name ?? "", paid: m.paid, balance: m.balance };
    }));
    return { name: g.name, phone: g.phone, idType: g.idType ?? "", idNo: g.idNo ?? "", stays };
  },
});
