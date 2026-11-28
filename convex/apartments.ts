import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { aptState } from "./schema";
import { requireStaff } from "./lib/session";
import { addDays, isLive } from "./lib/stay";

const first = (n: string) => n.split(" ")[0];

// Everything the Apartments page needs: each apartment, its status right now,
// and the bookings that fall inside the calendar window.
export const board = query({
  args: { token: v.string(), from: v.string(), days: v.number() },
  handler: async (ctx, { token, from, days }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const end = addDays(from, Math.min(days, 62));
    const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    return await Promise.all(
      apts.map(async (a) => {
        // Bookings that end after the window starts; the index is sorted by check-out day.
        const rs = (
          await ctx.db
            .query("reservations")
            .withIndex("by_apt", (q) => q.eq("aptId", a._id).gt("to", from))
            .collect()
        ).filter((r) => isLive(r.status));
        const withNames = await Promise.all(
          rs.map(async (r) => {
            const g = await ctx.db.get(r.guestId);
            return { _id: r._id, ref: r.ref, from: r.from, to: r.to, status: r.status, guest: g?.name ?? "Guest" };
          }),
        );
        const inHouse = withNames.find((r) => r.status === "in");
        const next = withNames.filter((r) => r.status === "booked").sort((x, y) => x.from.localeCompare(y.from))[0];
        return {
          _id: a._id,
          code: a.code,
          name: a.name,
          type: a.type,
          rate: a.rate,
          wknd: a.wknd,
          state: a.state,
          status: inHouse ? ("occupied" as const) : a.state,
          inHouse: inHouse ? { guest: inHouse.guest, to: inHouse.to } : null,
          next: next ? { guest: next.guest, from: next.from } : null,
          stays: withNames.filter((r) => r.from < end).map((r) => ({ ...r, short: `${first(r.guest)} ${(r.guest.split(" ")[1] ?? "")[0] ?? ""}.` })),
        };
      }),
    );
  },
});

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    return apts.map((a) => ({ _id: a._id, name: a.name, type: a.type, rate: a.rate, wknd: a.wknd, state: a.state }));
  },
});

export const setState = mutation({
  args: { token: v.string(), aptId: v.id("apartments"), state: aptState },
  handler: async (ctx, { token, aptId, state }) => {
    const me = await requireStaff(ctx, token, ["manager"]);
    const a = await ctx.db.get(aptId);
    if (!a) throw new ConvexError("That apartment no longer exists.");
    if (state === "maintenance") {
      const inHouse = (await ctx.db.query("reservations").withIndex("by_apt", (q) => q.eq("aptId", aptId)).collect()).some((r) => r.status === "in");
      if (inHouse) throw new ConvexError(`A guest is staying in ${a.name}. Check them out first.`);
    }
    await ctx.db.patch(aptId, { state });
    if (state === "ready")
      for (const t of await ctx.db.query("tasks").withIndex("by_apt", (q) => q.eq("aptId", aptId)).collect())
        if (t.status !== "done") await ctx.db.patch(t._id, { status: "done", doneAt: Date.now() });
    const what = state === "ready" ? "ready" : state === "maintenance" ? "under maintenance" : "being cleaned";
    await ctx.db.insert("activity", { staffId: me._id, text: `Marked ${a.name} ${what}`, at: Date.now() });
  },
});

export const create = mutation({
  args: { token: v.string(), name: v.string(), type: v.string(), rate: v.number(), wknd: v.number() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const name = a.name.trim().replace(/\s+/g, " ");
    const type = a.type.trim();
    if (!name) throw new ConvexError("Enter the apartment's name or number.");
    if (!type) throw new ConvexError("Enter the type, for example Studio or 2 bedroom.");
    if (!Number.isInteger(a.rate) || a.rate <= 0) throw new ConvexError("Enter the weekday price per night.");
    if (!Number.isInteger(a.wknd) || a.wknd <= 0) throw new ConvexError("Enter the Friday and Saturday price per night.");
    const all = await ctx.db.query("apartments").collect();
    if (all.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new ConvexError(`There is already an apartment called ${name}.`);
    const sort = all.reduce((m, x) => Math.max(m, x.sort), 0) + 1;
    await ctx.db.insert("apartments", { code: `A${sort}`, name, type, rate: a.rate, wknd: a.wknd, state: "ready", sort });
    await ctx.db.insert("activity", { staffId: me._id, text: `Added ${name}`, at: Date.now() });
    return name;
  },
});

export const saveRates = mutation({
  args: { token: v.string(), rates: v.array(v.object({ aptId: v.id("apartments"), rate: v.number(), wknd: v.number() })) },
  handler: async (ctx, { token, rates }) => {
    const me = await requireStaff(ctx, token, ["manager"]);
    for (const r of rates) {
      if (!Number.isInteger(r.rate) || !Number.isInteger(r.wknd) || r.rate <= 0 || r.wknd <= 0)
        throw new ConvexError("Every rate must be a whole number above zero.");
      const a = await ctx.db.get(r.aptId);
      if (!a) continue;
      if (a.rate !== r.rate || a.wknd !== r.wknd) await ctx.db.patch(r.aptId, { rate: r.rate, wknd: r.wknd });
    }
    await ctx.db.insert("activity", { staffId: me._id, text: "Updated nightly rates", at: Date.now() });
  },
});
