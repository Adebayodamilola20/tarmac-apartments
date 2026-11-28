import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { source } from "./schema";
import { requireStaff } from "./lib/session";
import { fd, logActivity, money, N, queueMessage } from "./lib/money";
import { isDay, isLive, lagosToday, nightsOf, overlaps, priceBreakdown, stayCost } from "./lib/stay";

const MAX_NIGHTS = 90;
const digits = (p: string) => p.replace(/\D/g, "");

// The booking already holding this apartment for any of these nights, if there is one.
async function clashFor(ctx: QueryCtx, aptId: Id<"apartments">, from: string, to: string) {
  const rs = await ctx.db
    .query("reservations")
    .withIndex("by_apt", (q) => q.eq("aptId", aptId).gt("to", from))
    .collect();
  return rs.find((r) => isLive(r.status) && overlaps(r, { from, to })) ?? null;
}

async function freeApts(ctx: QueryCtx, from: string, to: string) {
  const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
  const free: Doc<"apartments">[] = [];
  for (const a of apts) if (a.state !== "maintenance" && !(await clashFor(ctx, a._id, from, to))) free.push(a);
  return free;
}

function dateProblem(from: string, to: string, today: string) {
  if (!isDay(from) || !isDay(to) || to <= from) return "Check-out must be after check-in.";
  if (from < today) return "Check-in can't be in the past.";
  if (nightsOf(from, to) > MAX_NIGHTS) return `A booking can be at most ${MAX_NIGHTS} nights.`;
  return null;
}

// The live check behind the New reservation form. The same rules run again in `create`.
export const check = query({
  args: { token: v.string(), aptId: v.id("apartments"), from: v.string(), to: v.string(), today: v.string() },
  handler: async (ctx, { token, aptId, from, to, today }) => {
    await requireStaff(ctx, token, ["manager"]);
    const problem = dateProblem(from, to, today);
    if (problem) return { kind: "bad" as const, text: problem };
    const a = await ctx.db.get(aptId);
    if (!a) return { kind: "bad" as const, text: "Pick an apartment." };
    if (a.state === "maintenance") return { kind: "bad" as const, text: `${a.name} is under maintenance.` };
    const c = await clashFor(ctx, aptId, from, to);
    if (c) {
      const g = await ctx.db.get(c.guestId);
      const alts = (await freeApts(ctx, from, to)).map((x) => ({ _id: x._id, name: x.name }));
      return { kind: "clash" as const, apt: a.name, guest: g?.name ?? "another guest", from: c.from, to: c.to, ref: c.ref, alts };
    }
    return { kind: "free" as const, apt: a.name, rate: a.rate, wknd: a.wknd, ...priceBreakdown(a, from, to) };
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    guestName: v.string(),
    phone: v.string(),
    aptId: v.id("apartments"),
    from: v.string(),
    to: v.string(),
    source,
    deposit: v.number(),
    depositMethod: v.union(v.literal("Transfer"), v.literal("POS"), v.literal("Cash")),
  },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const name = a.guestName.trim().replace(/\s+/g, " ");
    const phone = a.phone.trim();
    if (!name) throw new ConvexError("Enter the guest's name.");
    if (phone && digits(phone).length < 7) throw new ConvexError("That phone number looks too short.");
    const problem = dateProblem(a.from, a.to, lagosToday());
    if (problem) throw new ConvexError(problem);
    const apt = await ctx.db.get(a.aptId);
    if (!apt) throw new ConvexError("Pick an apartment.");
    if (apt.state === "maintenance") throw new ConvexError(`${apt.name} is under maintenance.`);
    // Convex runs this whole mutation as one transaction, so two people can't book the same nights at once.
    const c = await clashFor(ctx, a.aptId, a.from, a.to);
    if (c) throw new ConvexError(`${apt.name} is already booked ${fd(c.from)} – ${fd(c.to)} (${c.ref}). It can't be booked twice.`);
    if (!Number.isFinite(a.deposit) || a.deposit < 0) throw new ConvexError("The deposit must be zero or more.");

    // A returning guest is one with the same name and the same phone. Anything else is a new
    // guest record, so one person's booking can never rename another's.
    const same = (x: Doc<"guests">) => x.name.toLowerCase() === name.toLowerCase() && digits(x.phone) === digits(phone);
    const g = (await ctx.db.query("guests").collect()).find(same);
    const guestId = g ? g._id : await ctx.db.insert("guests", { name, phone });

    const settings = await ctx.db.query("settings").first();
    if (!settings) throw new ConvexError("The system isn't set up yet. Run the seed first.");
    const ref = `TLA-${settings.nextRef}`;
    await ctx.db.patch(settings._id, { nextRef: settings.nextRef + 1 });

    const now = Date.now();
    const total = stayCost(apt, a.from, a.to);
    const resId = await ctx.db.insert("reservations", {
      ref, guestId, aptId: a.aptId, from: a.from, to: a.to, status: "booked", source: a.source,
      price: total, extra: 0, createdAt: now, createdBy: me._id, caution: 0,
    });
    const deposit = Math.min(Math.round(a.deposit), total);
    if (deposit > 0) await ctx.db.insert("payments", { resId, amount: deposit, method: a.depositMethod, at: now, by: me._id });

    await queueMessage(ctx, `Guest · ${name}`,
      `Hi ${name.split(" ")[0]}, your booking ${ref} for ${apt.name}, ${fd(a.from)} – ${fd(a.to)}, is confirmed. Total ${N(total)}.`);
    await logActivity(ctx, me._id, `Booked ${apt.name} for ${name}`);
    return { ref, apt: apt.name };
  },
});

const TABS = ["upcoming", "in", "past", "all"] as const;

export const list = query({
  args: { token: v.string(), tab: v.union(...TABS.map((t) => v.literal(t))) },
  handler: async (ctx, { token, tab }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    let rs: Doc<"reservations">[];
    if (tab === "upcoming") rs = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect();
    else if (tab === "in") rs = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect();
    else rs = await ctx.db.query("reservations").collect();
    if (tab === "past") rs = rs.filter((r) => r.status === "out" || r.status === "cancelled");
    const newestFirst = tab === "past" || tab === "all";
    rs.sort((a, b) => (newestFirst ? b.from.localeCompare(a.from) : a.from.localeCompare(b.from)));
    const active = (await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect()).length +
      (await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect()).length;
    const rows = await Promise.all(
      rs.slice(0, 300).map(async (r) => {
        const [g, apt, m] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId), money(ctx, r)]);
        return {
          _id: r._id, ref: r.ref, source: r.source, from: r.from, to: r.to, status: r.status,
          guest: g?.name ?? "Guest", apt: apt?.name ?? "Apartment",
          total: m.total, paid: m.paid, balance: m.balance,
        };
      }),
    );
    return { rows, active };
  },
});

// Names and phones for the "Guest name" suggestions in the booking form.
export const guestSuggestions = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager"]);
    const gs = await ctx.db.query("guests").order("desc").take(500);
    return gs.map((g) => ({ name: g.name, phone: g.phone }));
  },
});
