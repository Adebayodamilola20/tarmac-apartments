import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { logActivity } from "./lib/money";
import { lagosToday } from "./lib/stay";

const dayStart = (day: string) => Date.parse(day + "T00:00:00+01:00");

// A guard is on shift from "Start my shift" until "End my shift" (looked back over 36 hours).
export async function shiftSince(ctx: QueryCtx, staffId: Id<"staff">) {
  const recent = await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", Date.now() - 36 * 3600e3)).collect();
  const last = recent.filter((l) => l.staffId === staffId && (l.kind === "Shift" || l.kind === "Handover")).sort((a, b) => b.at - a.at)[0];
  return last && last.kind === "Shift" ? last.at : null;
}

// Security: three buttons, guests expected, guests leaving, visitors on site, today's log.
export const gate = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    const day = lagosToday();
    const logs = await ctx.db.query("log").withIndex("by_at", (q) => q.gte("at", dayStart(day))).order("desc").collect();
    const named = await Promise.all(logs.map(async (l) => ({ _id: l._id, kind: l.kind, text: l.text, at: l.at, who: (await ctx.db.get(l.staffId))?.name ?? "", out: l.out ?? null, visitor: l.visitor ?? null, action: l.action ?? null, resId: l.resId ?? null })));
    const booked = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "booked")).collect();
    const inHouse = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "in")).collect();
    const out = await ctx.db.query("reservations").withIndex("by_status", (q) => q.eq("status", "out")).collect();
    const arrivedIds = new Set(logs.filter((l) => l.kind === "Arrival" && l.resId).map((l) => l.resId));
    const leftIds = new Set(logs.filter((l) => l.kind === "Departure" && l.resId).map((l) => l.resId));
    const withGuest = async (r: (typeof booked)[number]) => {
      const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
      return { _id: r._id, guest: g?.name ?? "Guest", phone: g?.phone ?? "", apt: a?.name ?? "", status: r.status };
    };
    const expected = await Promise.all(booked.filter((r) => r.from === day && !arrivedIds.has(r._id)).map(withGuest));
    const leaving = await Promise.all([...inHouse, ...out].filter((r) => r.to === day && r.from !== day && !leftIds.has(r._id)).map(withGuest));
    const handover = named.find((l) => l.kind === "Handover" && logs.find((x) => x._id === l._id)?.staffId !== me._id) ?? null;
    const apts = (await ctx.db.query("apartments").withIndex("by_sort").collect()).map((a) => a.name);
    return {
      me: { name: me.name, title: me.title },
      shiftSince: await shiftSince(ctx, me._id),
      expected, leaving,
      visitors: named.filter((l) => l.kind === "Visitor" && !l.out),
      handover,
      log: named,
      apartments: apts,
    };
  },
});

export const arrived = mutation({
  args: { token: v.string(), resId: v.id("reservations") },
  handler: async (ctx, { token, resId }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    const r = await ctx.db.get(resId);
    if (!r || r.status !== "booked") throw new ConvexError("That guest isn't expected.");
    const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
    await ctx.db.insert("log", { kind: "Arrival", text: `${g?.name} arrived (${a?.name})`, staffId: me._id, at: Date.now(), resId });
    await logActivity(ctx, me._id, `Logged ${g?.name} arriving`);
    return g?.name ?? "";
  },
});

export const left = mutation({
  args: { token: v.string(), resId: v.id("reservations") },
  handler: async (ctx, { token, resId }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    const r = await ctx.db.get(resId);
    if (!r) throw new ConvexError("That booking no longer exists.");
    const [g, a] = await Promise.all([ctx.db.get(r.guestId), ctx.db.get(r.aptId)]);
    const now = Date.now();
    await ctx.db.insert("log", { kind: "Departure", text: `${g?.name} left (${a?.name})`, staffId: me._id, at: now, resId });
    // Guest walked out without checking out at the desk: warn the manager.
    if (r.status === "in") await ctx.db.insert("log", { kind: "Problem", text: `${g?.name} left ${a?.name} without checking out at the desk`, staffId: me._id, at: now + 1, resId });
    await logActivity(ctx, me._id, `Logged ${g?.name} leaving`);
    return { guest: g?.name ?? "", warned: r.status === "in" };
  },
});

export const visitor = mutation({
  args: { token: v.string(), name: v.string(), apt: v.string(), why: v.string(), plate: v.string() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["security"]);
    const name = a.name.trim(), plate = a.plate.trim().toUpperCase();
    if (!name) throw new ConvexError("Enter the visitor's name.");
    const now = Date.now();
    const where = a.apt.trim() ? ` visiting ${a.apt.trim()}` : "";
    await ctx.db.insert("log", { kind: "Visitor", text: `${name}${where}${a.why.trim() ? ` · ${a.why.trim()}` : ""}`, staffId: me._id, at: now, visitor: name });
    if (plate) await ctx.db.insert("log", { kind: "Vehicle", text: `${plate} · ${name}${where}`, staffId: me._id, at: now + 1 });
    await logActivity(ctx, me._id, `Logged visitor ${name}`);
    return name;
  },
});

export const visitorOut = mutation({
  args: { token: v.string(), logId: v.id("log") },
  handler: async (ctx, { token, logId }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    const l = await ctx.db.get(logId);
    if (!l || l.kind !== "Visitor") throw new ConvexError("That isn't a visitor.");
    if (l.out) return;
    await ctx.db.patch(logId, { out: Date.now() });
    await logActivity(ctx, me._id, `Logged visitor ${l.visitor} leaving`);
  },
});

export const incident = mutation({
  args: { token: v.string(), what: v.string(), where: v.string(), action: v.string() },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["security"]);
    if (!a.what.trim()) throw new ConvexError("Say what happened.");
    await ctx.db.insert("log", { kind: "Incident", text: `${a.what.trim()}${a.where.trim() ? ` · ${a.where.trim()}` : ""}`, staffId: me._id, at: Date.now(), action: a.action.trim() || undefined });
    await logActivity(ctx, me._id, "Reported an incident");
  },
});

export const startShift = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    if (await shiftSince(ctx, me._id)) throw new ConvexError("You're already on shift.");
    await ctx.db.insert("log", { kind: "Shift", text: `${me.name} started ${me.title.toLowerCase().includes("night") ? "night" : "day"} shift`, staffId: me._id, at: Date.now() });
    await logActivity(ctx, me._id, "Started shift");
  },
});

export const endShift = mutation({
  args: { token: v.string(), note: v.string() },
  handler: async (ctx, { token, note }) => {
    const me = await requireStaff(ctx, token, ["security"]);
    const since = await shiftSince(ctx, me._id);
    if (!since) throw new ConvexError("You haven't started a shift.");
    if (!note.trim()) throw new ConvexError("Write a short note for the next guard.");
    await ctx.db.insert("log", { kind: "Handover", text: note.trim(), staffId: me._id, at: Date.now() });
    await logActivity(ctx, me._id, "Ended shift");
    return { minutes: Math.round((Date.now() - since) / 60000) };
  },
});
