import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireStaff } from "./lib/session";
import { CHECKOUT_LIST, DAILY_LIST, logActivity, queueMessage } from "./lib/money";

async function taskRow(ctx: QueryCtx, t: Doc<"tasks">) {
  const a = await ctx.db.get(t.aptId);
  return { _id: t._id, aptId: t.aptId, apt: a?.name ?? "Apartment", kind: t.kind, status: t.status, items: t.items, at: t.at, doneAt: t.doneAt ?? null, staffId: t.staffId ?? null };
}

/* ---------- housekeeper: own jobs only ---------- */

export const mine = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await requireStaff(ctx, token, ["housekeeper"]);
    const ts = await ctx.db.query("tasks").withIndex("by_staff", (q) => q.eq("staffId", me._id)).collect();
    const dayAgo = Date.now() - 864e5;
    const rows = await Promise.all(ts.filter((t) => t.status !== "done" || (t.doneAt ?? 0) > dayAgo).map((t) => taskRow(ctx, t)));
    const rank = { doing: 0, todo: 1, done: 2 };
    return rows.sort((a, b) => rank[a.status] - rank[b.status] || a.at - b.at);
  },
});

export const tick = mutation({
  args: { token: v.string(), taskId: v.id("tasks"), i: v.number() },
  handler: async (ctx, { token, taskId, i }) => {
    const me = await requireStaff(ctx, token, ["housekeeper"]);
    const t = await ctx.db.get(taskId);
    if (!t || t.staffId !== me._id) throw new ConvexError("That job isn't yours.");
    if (t.status === "done") throw new ConvexError("This job is already finished.");
    if (!t.items[i]) throw new ConvexError("That item doesn't exist.");
    const items = t.items.map((x, j) => (j === i ? { ...x, done: !x.done } : x));
    await ctx.db.patch(taskId, { items, status: "doing" });
    if (t.status === "todo") {
      const a = await ctx.db.get(t.aptId);
      await logActivity(ctx, me._id, `Started cleaning ${a?.name ?? "an apartment"}`);
    }
  },
});

export const finish = mutation({
  args: { token: v.string(), taskId: v.id("tasks") },
  handler: async (ctx, { token, taskId }) => {
    const me = await requireStaff(ctx, token, ["housekeeper"]);
    const t = await ctx.db.get(taskId);
    if (!t || t.staffId !== me._id) throw new ConvexError("That job isn't yours.");
    if (!t.items.every((x) => x.done)) throw new ConvexError("Tick every item to finish.");
    const a = await ctx.db.get(t.aptId);
    await ctx.db.patch(taskId, { status: "done", doneAt: Date.now() });
    // A finished check-out clean makes the apartment ready for the next guest.
    if (t.kind === "Checkout clean" && a && a.state === "cleaning") await ctx.db.patch(a._id, { state: "ready" });
    await logActivity(ctx, me._id, `Finished cleaning ${a?.name ?? "an apartment"}`);
    return { apt: a?.name ?? "", ready: t.kind === "Checkout clean" };
  },
});

// Housekeeper or manager reports a problem (maintenance, damage). The manager and the Director see it.
export const problem = mutation({
  args: { token: v.string(), aptId: v.id("apartments"), text: v.string() },
  handler: async (ctx, { token, aptId, text }) => {
    const me = await requireStaff(ctx, token, ["housekeeper", "manager"]);
    const a = await ctx.db.get(aptId);
    if (!a) throw new ConvexError("Pick an apartment.");
    if (!text.trim()) throw new ConvexError("Say what the problem is.");
    await ctx.db.insert("log", { kind: "Problem", text: `${a.name}: ${text.trim()}`, staffId: me._id, at: Date.now() });
    await logActivity(ctx, me._id, `Reported a problem in ${a.name}`);
  },
});

/* ---------- manager: everyone's jobs ---------- */

export const board = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireStaff(ctx, token, ["manager"]);
    const hks = (await ctx.db.query("staff").collect()).filter((s) => s.role === "housekeeper" && s.active);
    const all = await ctx.db.query("tasks").collect();
    const dayAgo = Date.now() - 864e5;
    const recent = all.filter((t) => t.status !== "done" || (t.doneAt ?? 0) > dayAgo);
    const rows = await Promise.all(recent.map((t) => taskRow(ctx, t)));
    const order = (a: { status: string }, b: { status: string }) => Number(a.status === "done") - Number(b.status === "done");
    const apts = (await ctx.db.query("apartments").withIndex("by_sort").collect()).map((a) => ({ _id: a._id, name: a.name, state: a.state }));
    return {
      housekeepers: hks.map((h) => ({ _id: h._id, name: h.name, tasks: rows.filter((t) => t.staffId === h._id).sort(order) })),
      unassigned: rows.filter((t) => !t.staffId && t.status !== "done"),
      apartments: apts,
    };
  },
});

export const assign = mutation({
  args: { token: v.string(), taskId: v.id("tasks"), staffId: v.id("staff") },
  handler: async (ctx, { token, taskId, staffId }) => {
    const me = await requireStaff(ctx, token, ["manager"]);
    const [t, h] = await Promise.all([ctx.db.get(taskId), ctx.db.get(staffId)]);
    if (!t || t.status === "done") throw new ConvexError("That job is already finished.");
    if (!h || h.role !== "housekeeper" || !h.active) throw new ConvexError("Pick a housekeeper.");
    await ctx.db.patch(taskId, { staffId });
    const a = await ctx.db.get(t.aptId);
    await queueMessage(ctx, `Housekeeper · ${h.name}`, `New job: ${t.kind.toLowerCase()} in ${a?.name ?? "an apartment"}.`);
    await logActivity(ctx, me._id, `Gave ${a?.name ?? "a"} ${t.kind.toLowerCase()} to ${h.name}`);
  },
});

export const create = mutation({
  args: { token: v.string(), aptId: v.id("apartments"), kind: v.union(v.literal("Daily clean"), v.literal("Checkout clean")), staffId: v.id("staff") },
  handler: async (ctx, a) => {
    const me = await requireStaff(ctx, a.token, ["manager"]);
    const [apt, h] = await Promise.all([ctx.db.get(a.aptId), ctx.db.get(a.staffId)]);
    if (!apt) throw new ConvexError("Pick an apartment.");
    if (!h || h.role !== "housekeeper" || !h.active) throw new ConvexError("Pick a housekeeper.");
    const list = a.kind === "Checkout clean" ? CHECKOUT_LIST : DAILY_LIST;
    await ctx.db.insert("tasks", { aptId: apt._id, kind: a.kind, staffId: h._id, items: list.map((t) => ({ t, done: false })), status: "todo", at: Date.now() });
    if (a.kind === "Checkout clean" && apt.state === "ready") await ctx.db.patch(apt._id, { state: "cleaning" });
    await queueMessage(ctx, `Housekeeper · ${h.name}`, `New job: ${a.kind.toLowerCase()} in ${apt.name}.`);
    await logActivity(ctx, me._id, `Sent ${h.name} a ${a.kind.toLowerCase()} in ${apt.name}`);
    return { apt: apt.name, who: h.name };
  },
});
