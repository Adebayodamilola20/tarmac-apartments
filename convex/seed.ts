import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

// SAMPLE apartments and the recommended default rules (docs/OPEN_QUESTIONS.md).
// Names and prices are placeholders until Tarmac sends the real list.
//   npx convex run seed:run
const SAMPLE_APTS = [
  { code: "A1", name: "Apartment 1", type: "Studio", rate: 55000, wknd: 65000 },
  { code: "A2", name: "Apartment 2", type: "Studio", rate: 55000, wknd: 65000 },
  { code: "A3", name: "Apartment 3", type: "1 bedroom", rate: 80000, wknd: 95000 },
  { code: "A4", name: "Apartment 4", type: "1 bedroom", rate: 80000, wknd: 95000 },
  { code: "A5", name: "Apartment 5", type: "1 bedroom", rate: 80000, wknd: 95000 },
  { code: "A6", name: "Apartment 6", type: "1 bedroom", rate: 80000, wknd: 95000 },
  { code: "A7", name: "Apartment 7", type: "2 bedroom", rate: 130000, wknd: 150000 },
  { code: "A8", name: "Penthouse", type: "3 bedroom", rate: 180000, wknd: 210000 },
];

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const done: string[] = [];
    if (!(await ctx.db.query("settings").first())) {
      await ctx.db.insert("settings", {
        fullPayFirst: true,
        caution: 50000,
        approvalLimit: 100000,
        checkIn: "2:00pm",
        checkOut: "12:00 noon",
        nextRef: 1001,
      });
      done.push("default rules");
    }
    if (!(await ctx.db.query("apartments").first())) {
      for (const [i, a] of SAMPLE_APTS.entries()) await ctx.db.insert("apartments", { ...a, state: "ready", sort: i + 1 });
      done.push(`${SAMPLE_APTS.length} sample apartments`);
    }
    return done.length ? `Added ${done.join(" and ")}.` : "Already set up. Nothing changed.";
  },
});

// From the command line only: wipe test bookings, guests, payments, messages, logs and
// test staff. Keeps the rules and the named logins; with apartments:true, removes the apartments too.
//   npx convex run seed:clearTestData '{"keepEmails":["manager@test.tarmac","director@test.tarmac"]}'
export const clearTestData = internalMutation({
  args: { keepEmails: v.array(v.string()), apartments: v.optional(v.boolean()) },
  handler: async (ctx, { keepEmails, apartments }) => {
    const n: Record<string, number> = {};
    for (const t of ["reservations", "guests", "payments", "tasks", "log", "expenses", "messages", "activity", "sessions"] as const) {
      const rows = await ctx.db.query(t).collect();
      for (const r of rows) await ctx.db.delete(r._id);
      n[t] = rows.length;
    }
    let staff = 0;
    for (const s of await ctx.db.query("staff").collect())
      if (!keepEmails.includes(s.email)) { await ctx.db.delete(s._id); staff++; }
    n.staff = staff;
    for (const a of await ctx.db.query("apartments").collect()) {
      if (apartments) await ctx.db.delete(a._id);
      else if (a.state !== "ready") await ctx.db.patch(a._id, { state: "ready" });
    }
    if (apartments) n.apartments = 1;
    const set = await ctx.db.query("settings").first();
    if (set) await ctx.db.patch(set._id, { nextRef: 1001 });
    return n;
  },
});
