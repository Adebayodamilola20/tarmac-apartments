import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { isOverdue, money } from "./lib/money";
import { addDays, lagosToday, nightsOf, SOURCES } from "./lib/stay";
import { CATEGORIES } from "./expenses";
import { shiftSince } from "./security";

const dayStart = (day: string) => Date.parse(day + "T00:00:00+01:00");

// The Director's view: everything at a glance (docs/REQUIREMENTS.md, "The goal").
export const overview = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["director"]);
    const day = lagosToday();
    const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    const inHouse = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect();
    const booked = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect();
    const out = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "out")).collect();
    const occ = new Set(inHouse.map((r) => r.aptId));
    const status = (a: Doc<"apartments">) => (occ.has(a._id) ? "occupied" : a.state);
    const pays = await ctx.db.query("payments").withIndex("by_at", (q) => q.gte("at", dayStart(day.slice(0, 8) + "01"))).collect();
    const today = pays.filter((p) => p.at >= dayStart(day)).reduce((s, p) => s + p.amount, 0);
    const month = pays.reduce((s, p) => s + p.amount, 0);

    const g = async (r: Doc<"reservations">) => {
      const [gu, a, m] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId), money(ctx, r)]);
      return { _id: r._id, guest: gu?.name ?? "", apt: a?.name ?? "", nights: nightsOf(r.from, r.to), from: r.from, to: r.to, status: r.status, balance: m.balance, overdue: isOverdue(r) };
    };
    const logs = await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", dayStart(day))).collect();
    const atGate = new Set(logs.filter((l) => l.kind === "Arrival").map((l) => l.resId));
    const arriving = (await Promise.all([...booked.filter((r) => r.from === day), ...inHouse.filter((r) => r.from === day)].map(g))).map((r) => ({ ...r, atGate: atGate.has(r._id) }));
    const leaving = await Promise.all([...inHouse.filter((r) => r.to <= day && r.from !== day), ...out.filter((r) => r.to === day)].map(g));
    const owing = (await Promise.all([...inHouse, ...booked.filter((r) => r.from <= addDays(day, 1)), ...out].map(g))).filter((r) => r.balance > 0);

    // Staff right now: what each person last did today.
    const staff = (await ctx.db.query("staff").collect()).filter((s) => s.active && s.role !== "director");
    const acts = await ctx.db.query("activity").withIndex("by_at", (q) => q.gte("at", dayStart(day))).order("desc").collect();
    const tasks = await ctx.db.query("tasks").collect();
    const shifts = new Map(await Promise.all(staff.filter((s) => s.role === "security").map(async (s) => [s._id, await shiftSince(ctx, s._id)] as const)));
    const people = staff.map((s) => {
      const last = acts.find((a) => a.staffId === s._id);
      if (s.role === "housekeeper") {
        const doing = tasks.find((t) => t.staffId === s._id && t.status === "doing");
        const waiting = tasks.filter((t) => t.staffId === s._id && t.status === "todo").length;
        const aptName = doing ? apts.find((a) => a._id === doing.aptId)?.name : "";
        if (doing) return { _id: s._id, name: s.name, title: s.title, line: `Cleaning ${aptName} · ${doing.items.filter((i) => i.done).length} of ${doing.items.length} done`, state: "Working" };
        if (waiting) return { _id: s._id, name: s.name, title: s.title, line: `${waiting} job${waiting > 1 ? "s" : ""} waiting`, state: "Next job" };
        return { _id: s._id, name: s.name, title: s.title, line: last?.text ?? "No jobs right now", state: "Free" };
      }
      if (s.role === "security") {
        const since = shifts.get(s._id) ?? null;
        return { _id: s._id, name: s.name, title: s.title, line: since ? (last ? last.text : "On shift") : "Off duty", lastAt: since ? last?.at ?? null : null, shiftSince: since, state: since ? "On shift" : "Off duty" };
      }
      return { _id: s._id, name: s.name, title: s.title, line: last ? last.text : "Nothing logged today", lastAt: last?.at ?? null, state: last ? "Active" : "Quiet" };
    });

    const reported = await Promise.all(logs.filter((l) => l.kind === "Incident" || l.kind === "Problem").sort((a, b) => b.at - a.at).map(async (l) => ({ _id: l._id, kind: l.kind, text: l.text, at: l.at, who: (await ctx.db.get(l.staffId))?.name ?? "" })));
    const pending = await Promise.all((await ctx.db.query("expenses").collect()).filter((e) => e.status === "pending").map(async (e) => ({ _id: e._id, cat: e.cat, what: e.what, amount: e.amount, day: e.day, by: (await ctx.db.get(e.by))?.name ?? "" })));
    const held = [...inHouse, ...booked].filter((r) => r.cautionState === "held").reduce((s, r) => s + r.caution, 0);

    return {
      occupied: occ.size, total: apts.length, ready: apts.filter((a) => status(a) === "ready").length,
      money: { today, month, owed: owing.reduce((s, r) => s + r.balance, 0), held },
      pending, arriving, leaving,
      apartments: apts.map((a) => ({ _id: a._id, name: a.name, status: status(a) })),
      people, owing, reported,
    };
  },
});

// Reports for today, the last 7 days, or this month (docs/REQUIREMENTS.md, item 14).
export const reports = query({
  args: { token: v.string(), period: v.union(v.literal("today"), v.literal("week"), v.literal("month")) },
  handler: async (ctx, { token, period }) => {
    await requireStaff(ctx, token, ["director", "manager"]);
    const day = lagosToday();
    const from = period === "today" ? day : period === "week" ? addDays(day, -6) : day.slice(0, 8) + "01";
    const days = nightsOf(from, day) + 1;
    const inR = (d: string) => d >= from && d <= day;
    const t0 = dayStart(from), t1 = dayStart(addDays(day, 1));

    const moneyIn = (await ctx.db.query("payments").withIndex("by_at", (q) => q.gte("at", t0).lt("at", t1)).collect()).filter((p) => p.method !== "From caution").reduce((s, p) => s + p.amount, 0);
    const exps = (await ctx.db.query("expenses").collect()).filter((e) => inR(e.day) && e.status === "approved");
    const spent = exps.reduce((s, e) => s + e.amount, 0);

    const apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    const per = new Map(apts.map((a) => [a._id, { name: a.name, nights: 0, rev: 0 }]));
    let sold = 0, roomRev = 0;
    const all = await ctx.db.query("reservations").collect();
    for (const r of all) {
      if (r.status === "cancelled") continue;
      const n = nightsOf(r.from, r.to), each = r.price / n;
      for (let d = r.from; d < r.to; d = addDays(d, 1)) if (inR(d)) {
        sold++; roomRev += each;
        const x = per.get(r.aptId); if (x) { x.nights++; x.rev += each; }
      }
    }
    const available = apts.length * days;
    const made = all.filter((r) => inR(lagosToday(r.createdAt)));
    const logs = await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", t0).lt("at", t1)).collect();
    const cleaned = (await ctx.db.query("tasks").collect()).filter((t) => t.doneAt && t.doneAt >= t0 && t.doneAt < t1).length;
    const live = all.filter((r) => r.status === "in" || r.status === "booked" || r.status === "out");
    let owed = 0;
    for (const r of live) if (r.status !== "booked" || r.from <= day) owed += (await money(ctx, r)).balance;

    return {
      from, to: day,
      moneyIn, spent, left: moneyIn - spent,
      occupancy: available ? Math.round((sold / available) * 100) : 0,
      adr: sold ? roomRev / sold : 0,
      revpar: available ? roomRev / available : 0,
      newBookings: made.length,
      sources: SOURCES.map((s) => ({ source: s, n: made.filter((r) => r.source === s).length })).filter((x) => x.n),
      cancelRate: made.length ? Math.round((made.filter((r) => r.status === "cancelled").length / made.length) * 100) : 0,
      byApartment: [...per.values()].map((x) => ({ ...x, rev: Math.round(x.rev) })),
      byCategory: CATEGORIES.map((c) => ({ cat: c, amount: exps.filter((e) => e.cat === c).reduce((s, e) => s + e.amount, 0) })).filter((x) => x.amount),
      ops: {
        cleaned,
        incidents: logs.filter((l) => l.kind === "Incident").length,
        problems: logs.filter((l) => l.kind === "Problem").length,
        held: all.filter((r) => r.cautionState === "held").reduce((s, r) => s + r.caution, 0),
        owed,
      },
    };
  },
});
