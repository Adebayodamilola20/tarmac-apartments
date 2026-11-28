import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { CHECKOUT_LIST, fd, firstName, isOverdue, logActivity, money, N, queueMessage, settingsOf } from "./lib/money";
import { lagosToday, nightsOf } from "./lib/stay";

const ID_TYPES = ["NIN", "International passport", "Driver's licence", "Voter's card"];
const desk = v.union(v.literal("Transfer"), v.literal("POS"), v.literal("Cash"));
const whole = (n: number) => Number.isFinite(n) && n >= 0 && Math.round(n) === n;

const dayStart = (day: string) => Date.parse(day + "T00:00:00+01:00");

async function getRes(ctx: QueryCtx, resId: Id<"reservations">) {
  const r = await ctx.db.get(resId);
  if (!r) throw new ConvexError("That booking no longer exists.");
  const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
  if (!g || !a) throw new ConvexError("That booking is missing its guest or apartment.");
  return { r, g, a };
}

async function arrivedAtGate(ctx: QueryCtx, resId: Id<"reservations">, today: string) {
  const logs = await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", dayStart(today))).collect();
  return logs.some((l) => l.kind === "Arrival" && l.resId === resId);
}

/* ---------- Today ---------- */

export const today = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const day = lagosToday();
    const s = await settingsOf(ctx);
    const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    const inHouse = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect();
    const booked = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect();
    const out = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "out")).collect();

    const row = async (r: Doc<"reservations">) => {
      const [g, a, m] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId), money(ctx, r)]);
      return {
        _id: r._id, ref: r.ref, status: r.status, from: r.from, to: r.to, nights: nightsOf(r.from, r.to),
        guest: g?.name ?? "Guest", apt: a?.name ?? "Apartment", balance: m.balance,
        atGate: r.status === "booked" ? await arrivedAtGate(ctx, r._id, day) : false,
        overdue: isOverdue(r),
      };
    };
    // Arrivals: due today (including anyone already checked in today).
    const arrivals = await Promise.all([...booked.filter((r) => r.from <= day), ...inHouse.filter((r) => r.from === day)].map(row));
    // Departures: due today or overdue, plus anyone who already left today.
    const departures = await Promise.all([
      ...inHouse.filter((r) => r.to <= day && r.from !== day),
      ...out.filter((r) => r.to === day),
    ].map(row));

    const occupied = new Set(inHouse.map((r) => r.aptId));
    const ready = apts.filter((a) => !occupied.has(a._id) && a.state === "ready").length;
    let owed = 0;
    for (const r of [...inHouse, ...booked.filter((x) => x.from <= day)]) owed += (await money(ctx, r)).balance;

    const tasks = (await ctx.db.query("tasks").collect()).filter((t) => t.status !== "done");
    const taskRows = await Promise.all(tasks.map(async (t) => {
      const [a, who] = await Promise.all([ctx.db.get(t.aptId), t.staffId ? ctx.db.get(t.staffId) : null]);
      return { _id: t._id, apt: a?.name ?? "Apartment", kind: t.kind, who: who?.name ?? "No housekeeper yet", done: t.items.filter((i) => i.done).length, of: t.items.length, status: t.status };
    }));

    const logs = (await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", dayStart(day))).order("desc").collect());
    const logRows = await Promise.all(logs.map(async (l) => ({ _id: l._id, kind: l.kind, text: l.text, at: l.at, who: (await ctx.db.get(l.staffId))?.name ?? "", out: l.out, visitor: l.visitor, action: l.action })));

    return {
      checkIn: s.checkIn, checkOut: s.checkOut,
      kpi: {
        occupied: occupied.size, apartments: apts.length, ready,
        toArrive: arrivals.filter((r) => r.status === "booked").length,
        toLeave: departures.filter((r) => r.status === "in").length,
        owed,
      },
      arrivals: arrivals.sort((a, b) => a.from.localeCompare(b.from)),
      departures,
      tasks: taskRows,
      gate: logRows.slice(0, 6),
      problems: logRows.filter((l) => l.kind === "Problem" || l.kind === "Incident"),
    };
  },
});

/* ---------- one booking, for the check-in / check-out / payment / cancel forms ---------- */

export const detail = query({
  args: { token: v.string(), resId: v.id("reservations") },
  handler: async (ctx, { token, resId }) => {
    await requireStaff(ctx, token, ["manager"]);
    const { r, g, a } = await getRes(ctx, resId);
    const m = await money(ctx, r);
    const s = await settingsOf(ctx);
    const cleaning = (await ctx.db.query("tasks").withIndex("by_apt", (q) => q.eq("aptId", a._id)).collect()).find((t) => t.status !== "done");
    const cleaner = cleaning?.staffId ? await ctx.db.get(cleaning.staffId) : null;
    // Cancellation policy (draft until Tarmac confirms): >72h before 2pm arrival: 100%, within 72h: 50%, on the day: 0%.
    const hours = (Date.parse(r.from + "T14:00:00+01:00") - Date.now()) / 36e5;
    const refundPct = r.from <= lagosToday() || hours <= 0 ? 0 : hours > 72 ? 100 : 50;
    return {
      _id: r._id, ref: r.ref, status: r.status, from: r.from, to: r.to, source: r.source,
      guest: g.name, phone: g.phone, idType: g.idType ?? "", idNo: g.idNo ?? "",
      apt: a.name, aptState: a.state,
      cleaning: cleaning ? { who: cleaner?.name ?? "", done: cleaning.items.filter((i) => i.done).length, of: cleaning.items.length } : null,
      total: m.total, price: r.price, extra: r.extra, paid: m.paid, balance: m.balance,
      caution: r.caution, cautionHeld: r.cautionState === "held" ? r.caution : 0,
      rules: { fullPayFirst: s.fullPayFirst, caution: s.caution, checkOut: s.checkOut },
      refundPct, refundDue: Math.round((m.paid * refundPct) / 100),
      idTypes: ID_TYPES,
    };
  },
});

/* ---------- check in ---------- */

export const checkIn = mutation({
  args: { token: v.string(), resId: v.id("reservations"), idType: v.string(), idNo: v.string(), amount: v.number(), caution: v.number(), method: desk },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const { r, g, a: apt } = await getRes(ctx, a.resId);
    if (r.status !== "booked") throw new ConvexError("This booking isn't waiting to check in.");
    if (r.from > lagosToday()) throw new ConvexError(`This guest is due on ${fd(r.from)}, not today.`);
    const inNow = (await ctx.db.query("reservations").withIndex("by_apt", (q) => q.eq("aptId", apt._id)).collect()).find((x) => x.status === "in");
    if (inNow) throw new ConvexError(`Someone is still checked in to ${apt.name}. Check them out first.`);
    if (apt.state !== "ready") throw new ConvexError(`${apt.name} isn't ready yet. Keys can be handed over once it's marked ready.`);
    const idNo = a.idNo.trim();
    if (!idNo) throw new ConvexError("Enter the guest's ID number. It's kept on their guest record.");
    if (!ID_TYPES.includes(a.idType)) throw new ConvexError("Pick the ID type.");
    if (!whole(a.amount) || !whole(a.caution)) throw new ConvexError("Amounts must be whole naira.");
    const s = await settingsOf(ctx);
    const m = await money(ctx, r);
    const amount = Math.min(a.amount, m.balance);
    if (s.fullPayFirst && m.balance - amount > 0)
      throw new ConvexError(`${N(m.balance - amount)} still owed. The rule says full payment before check-in. Collect it, or switch the rule off in Staff & settings.`);

    const now = Date.now();
    if (amount) await ctx.db.insert("payments", { resId: r._id, amount, method: a.method, at: now, by: me._id });
    await ctx.db.patch(g._id, { idType: a.idType, idNo });
    await ctx.db.patch(r._id, { status: "in", inAt: now, caution: a.caution, cautionState: a.caution ? "held" : undefined });
    await queueMessage(ctx, `Guest · ${g.name}`, `Welcome to Tarmac Luxury Apartments, ${firstName(g.name)}. You're in ${apt.name} until ${fd(r.to)}. Check-out is by ${s.checkOut}.`);
    await logActivity(ctx, me._id, `Checked in ${g.name} to ${apt.name}`);
    return { guest: g.name, apt: apt.name, amount, caution: a.caution };
  },
});

/* ---------- check out ---------- */

export const checkOut = mutation({
  args: { token: v.string(), resId: v.id("reservations"), extra: v.number(), extraWhat: v.string(), collect: v.number(), method: desk, inspected: v.boolean() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const { r, g, a: apt } = await getRes(ctx, a.resId);
    if (r.status !== "in") throw new ConvexError("This guest isn't checked in.");
    if (!a.inspected) throw new ConvexError("Tick keys returned and the inspection first.");
    if (!whole(a.extra) || !whole(a.collect)) throw new ConvexError("Amounts must be whole naira.");
    if (a.extra && !a.extraWhat.trim()) throw new ConvexError("Say what the extra charge is for.");

    const m = await money(ctx, r);
    const owed = m.balance + a.extra;
    const held = r.cautionState === "held" ? r.caution : 0;
    // Anything owed comes out of the caution deposit first; the rest of the deposit goes back.
    const fromCaution = Math.min(owed, held);
    const toCollect = owed - fromCaution;
    const refund = held - fromCaution;
    const collect = Math.min(a.collect, toCollect);
    if (toCollect - collect > 0) throw new ConvexError(`${N(toCollect - collect)} still owed. Collect the full balance before the guest leaves.`);

    const now = Date.now();
    if (fromCaution) await ctx.db.insert("payments", { resId: r._id, amount: fromCaution, method: "From caution", at: now, by: me._id });
    if (collect) await ctx.db.insert("payments", { resId: r._id, amount: collect, method: a.method, at: now, by: me._id });
    await ctx.db.patch(r._id, {
      status: "out", outAt: now,
      extra: r.extra + a.extra, extraWhat: a.extra ? [r.extraWhat, a.extraWhat.trim()].filter(Boolean).join("; ") : r.extraWhat,
      ...(held ? { cautionState: "refunded" as const, cautionRefund: refund } : {}),
    });

    // Cleaning job goes to the housekeeper with the fewest open jobs.
    await ctx.db.patch(apt._id, { state: "cleaning" });
    const hks = (await ctx.db.query("staff").collect()).filter((s) => s.role === "housekeeper" && s.active);
    const load = await Promise.all(hks.map(async (h) => ({
      h, open: (await ctx.db.query("tasks").withIndex("by_staff", (q) => q.eq("staffId", h._id)).collect()).filter((t) => t.status !== "done").length,
    })));
    const who: Doc<"staff"> | null = load.sort((x, y) => x.open - y.open)[0]?.h ?? null;
    await ctx.db.insert("tasks", { aptId: apt._id, kind: "Checkout clean", staffId: who?._id, items: CHECKOUT_LIST.map((t) => ({ t, done: false })), status: "todo", at: now });

    await queueMessage(ctx, `Guest · ${g.name}`, `Thanks for staying with us, ${firstName(g.name)}. Receipt for ${r.ref}: ${N(m.total + a.extra)} paid.${held ? ` Caution refund: ${N(refund)}.` : ""}`);
    if (who) await queueMessage(ctx, `Housekeeper · ${who.name}`, `New job: checkout clean in ${apt.name}.`);
    await logActivity(ctx, me._id, `Checked out ${g.name} from ${apt.name}`);
    return { guest: g.name, apt: apt.name, refund, held, cleaner: who?.name ?? null };
  },
});

/* ---------- record a payment ---------- */

export const pay = mutation({
  args: { token: v.string(), resId: v.id("reservations"), amount: v.number(), method: desk },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const { r, g } = await getRes(ctx, a.resId);
    if (r.status === "cancelled") throw new ConvexError("This booking was cancelled.");
    if (!whole(a.amount) || a.amount <= 0) throw new ConvexError("Enter an amount.");
    const m = await money(ctx, r);
    if (a.amount > m.balance) throw new ConvexError(`That's more than the ${N(m.balance)} balance.`);
    await ctx.db.insert("payments", { resId: r._id, amount: a.amount, method: a.method, at: Date.now(), by: me._id });
    const left = m.balance - a.amount;
    await queueMessage(ctx, `Guest · ${g.name}`, `Payment received: ${N(a.amount)} for ${r.ref}. ${left ? `Balance ${N(left)}.` : "Fully paid, thank you."}`);
    await logActivity(ctx, me._id, `Recorded ${N(a.amount)} from ${g.name}`);
    return { guest: g.name, amount: a.amount, left };
  },
});

/* ---------- cancel ---------- */

export const cancel = mutation({
  args: { token: v.string(), resId: v.id("reservations"), refund: v.number() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const { r, g, a: apt } = await getRes(ctx, a.resId);
    if (r.status !== "booked") throw new ConvexError("Only bookings that haven't checked in can be cancelled.");
    if (!whole(a.refund)) throw new ConvexError("The refund must be whole naira.");
    const m = await money(ctx, r);
    if (a.refund > m.paid) throw new ConvexError(`Can't refund more than the ${N(m.paid)} paid.`);
    await ctx.db.patch(r._id, { status: "cancelled" });
    if (a.refund) await ctx.db.insert("payments", { resId: r._id, amount: -a.refund, method: "Refund", at: Date.now(), by: me._id });
    await queueMessage(ctx, `Guest · ${g.name}`, `Your booking ${r.ref} has been cancelled.${a.refund ? ` Refund of ${N(a.refund)} is on its way.` : ""}`);
    await logActivity(ctx, me._id, `Cancelled ${r.ref}${a.refund ? `, refunded ${N(a.refund)}` : ""}`);
    return { ref: r.ref, apt: apt.name, refund: a.refund };
  },
});

/* ---------- receipt ---------- */

export const receipt = query({
  args: { token: v.string(), ref: v.string() },
  handler: async (ctx, { token, ref }) => {
    await requireStaff(ctx, token, ["manager", "director"]);
    const r = await ctx.db.query("reservations").withIndex("by_ref", (q) => q.eq("ref", ref)).unique();
    if (!r) return null;
    const [g, a, m] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId), money(ctx, r)]);
    return {
      ref: r.ref, status: r.status, from: r.from, to: r.to, nights: nightsOf(r.from, r.to),
      guest: g?.name ?? "", phone: g?.phone ?? "", apt: a?.name ?? "", aptType: a?.type ?? "",
      price: r.price, extra: r.extra, extraWhat: r.extraWhat ?? "", total: m.total, paid: m.paid, balance: m.balance,
      caution: r.caution, cautionState: r.cautionState ?? null, cautionRefund: r.cautionRefund ?? 0,
      payments: m.pays.sort((x, y) => x.at - y.at).map((p) => ({ _id: p._id, amount: p.amount, method: p.method, at: p.at })),
    };
  },
});
