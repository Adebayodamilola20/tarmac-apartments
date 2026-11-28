import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { logActivity, settingsOf } from "./lib/money";

export const rules = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token);
    const s = await settingsOf(ctx);
    return { fullPayFirst: s.fullPayFirst, caution: s.caution, approvalLimit: s.approvalLimit, checkIn: s.checkIn, checkOut: s.checkOut };
  },
});

export const saveRules = mutation({
  args: { token: v.string(), fullPayFirst: v.boolean(), caution: v.number(), approvalLimit: v.number() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const ok = (n: number) => Number.isInteger(n) && n >= 0;
    if (!ok(a.caution) || !ok(a.approvalLimit)) throw new ConvexError("Amounts must be whole naira.");
    const s = await settingsOf(ctx);
    await ctx.db.patch(s._id, { fullPayFirst: a.fullPayFirst, caution: a.caution, approvalLimit: a.approvalLimit });
    await logActivity(ctx, me._id, "Updated the rules");
  },
});

// Messages waiting to go out. In test mode they all go to the test number.
export const outbox = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager"]);
    const ms = await ctx.db.query("messages").withIndex("by_at").order("desc").take(10);
    return ms.map((m) => ({ _id: m._id, to: m.to, phone: m.phone, text: m.text, at: m.at, status: m.status }));
  },
});
