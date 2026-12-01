import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation } from "./_generated/server";
import { CHECKOUT_LIST, DAILY_LIST } from "./lib/money";
import { addDays, lagosToday, stayCost } from "./lib/stay";

// SAMPLE data for showing the MD how the system works. Every name, price and booking is made up.
// Wipe first, then load:
//   npx convex run seed:clearTestData '{"keepEmails":["manager@test.tarmac","director@test.tarmac"],"apartments":true}'
//   npx convex run demo:load '{"password":"…"}'
const STAFF = [
  { name: "Blessing Audu", role: "housekeeper", title: "Housekeeper", email: "blessing@sample.tarmac" },
  { name: "Grace Pam", role: "housekeeper", title: "Housekeeper", email: "grace@sample.tarmac" },
  { name: "Musa Danjuma", role: "security", title: "Security (day)", email: "musa@sample.tarmac" },
  { name: "Samuel Gyang", role: "security", title: "Security (night)", email: "samuel@sample.tarmac" },
] as const;

export const load = internalAction({
  args: { password: v.string() },
  handler: async (ctx, { password }): Promise<string> => {
    for (const s of STAFF) {
      const have = await ctx.runQuery(internal.auth.byEmail, { email: s.email });
      if (!have) await ctx.runAction(internal.auth.createStaff, { ...s, password });
    }
    return await ctx.runMutation(internal.demo.fill, {});
  },
});

export const fill = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query("reservations").first()) throw new ConvexError("There are bookings already. Wipe first.");
    const T = lagosToday(), d = (n: number) => addDays(T, n), now = Date.now();
    // A time today in Lagos, never in the future.
    const at = (day: string, h: number, m = 0) => Math.min(Date.parse(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+01:00`), now - 60_000);
    const staff = await ctx.db.query("staff").collect();
    const by = (email: string) => staff.find((s) => s.email === email)!._id;
    const mgr = by("manager@test.tarmac"), hk1 = by("blessing@sample.tarmac"), hk2 = by("grace@sample.tarmac"), sec1 = by("musa@sample.tarmac"), sec2 = by("samuel@sample.tarmac");
    await ctx.db.patch(mgr, { name: "Ngozi Daniel" });
    await ctx.db.patch(by("director@test.tarmac"), { name: "The Director" });

    // Apartments (samples)
    let apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    if (!apts.length) {
      const list = [["Apartment 1", "Studio", 55000, 65000], ["Apartment 2", "Studio", 55000, 65000], ["Apartment 3", "1 bedroom", 80000, 95000], ["Apartment 4", "1 bedroom", 80000, 95000],
        ["Apartment 5", "1 bedroom", 80000, 95000], ["Apartment 6", "1 bedroom", 80000, 95000], ["Apartment 7", "2 bedroom", 130000, 150000], ["Penthouse", "3 bedroom", 180000, 210000]] as const;
      for (const [i, [name, type, rate, wknd]] of list.entries())
        await ctx.db.insert("apartments", { code: `A${i + 1}`, name, type, rate, wknd, state: "ready", sort: i + 1 });
      apts = await ctx.db.query("apartments").withIndex("by_sort").collect();
    }
    const A = (n: number) => apts[n - 1];

    // Guests (samples)
    const G: Id<"guests">[] = [];
    for (const [name, phone] of [["Chinedu Eze", "0803 412 7781"], ["Amaka Obi", "0806 220 1934"], ["Tunde Bakare", "0812 557 0042"], ["Kemi Adeyemi", "0809 773 6610"],
      ["Ibrahim Musa", "0703 118 4495"], ["Funke Alade", "0816 940 2287"], ["David Okon", "0805 661 3070"], ["Zainab Sule", "0810 482 9953"],
      ["Emeka Nwosu", "0802 335 7718"], ["Halima Bello", "0807 004 5521"], ["Segun Ojo", "0813 290 6634"]])
      G.push(await ctx.db.insert("guests", { name, phone }));

    let ref = 1001;
    const book = async (g: number, a: number, from: string, to: string, status: "booked" | "in" | "out" | "cancelled", source: "WhatsApp" | "Phone" | "Walk-in" | "Website" | "Airbnb" | "Booking.com", extra = 0) => {
      const apt = A(a);
      const id = await ctx.db.insert("reservations", {
        ref: `TLA-${ref++}`, guestId: G[g - 1], aptId: apt._id, from, to, status, source, price: stayCost(apt, from, to), extra, extraWhat: extra ? "Laundry" : undefined,
        createdAt: at(addDays(from, -5), 10), createdBy: mgr,
        caution: status === "in" || status === "out" ? 50000 : 0,
        cautionState: status === "in" ? "held" : status === "out" ? "refunded" : undefined,
        cautionRefund: status === "out" ? 50000 - extra : undefined,
        inAt: status === "in" || status === "out" ? at(from, 14, 30) : undefined,
        outAt: status === "out" ? at(to, 11, 30) : undefined,
      });
      if (status === "in" || status === "out") await ctx.db.patch(G[g - 1], { idType: "NIN", idNo: String(10000000000 + g * 7919) });
      return { id, total: stayCost(apt, from, to) + extra };
    };
    const pay = (resId: Id<"reservations">, amount: number, method: "Transfer" | "POS" | "Cash" | "Online" | "From caution", time: number) =>
      ctx.db.insert("payments", { resId, amount, method, at: time, by: mgr });

    // Past stays (for reports and guest history)
    for (const [g, a, f, t, src] of [[11, 2, -20, -17, "WhatsApp"], [10, 7, -14, -11, "Airbnb"], [11, 3, -12, -8, "Phone"], [2, 1, -9, -6, "Walk-in"], [9, 8, -7, -5, "Website"], [10, 4, -4, 0, "WhatsApp"]] as const) {
      const r = await book(g, a, d(f), d(t), "out", src);
      await pay(r.id, r.total, src === "Website" ? "Online" : "Transfer", at(d(f), 15));
    }
    const c = await book(3, 6, d(-16), d(-13), "cancelled", "Booking.com");
    void c;

    // In house now
    const r1 = await book(1, 1, d(-2), d(1), "in", "Website"); await pay(r1.id, r1.total, "Online", at(d(-3), 20));
    const r2 = await book(2, 3, d(-1), d(3), "in", "Phone"); await pay(r2.id, 170000, "Transfer", at(d(-1), 15)); await pay(r2.id, 80000, "Transfer", at(T, 9, 40));
    const r3 = await book(3, 5, d(-3), d(0), "in", "Walk-in"); await pay(r3.id, r3.total, "POS", at(d(-3), 14));
    const r4 = await book(4, 7, d(-4), d(0), "in", "Airbnb", 15000); await pay(r4.id, r4.total - 65000, "POS", at(d(-4), 14));
    const r5 = await book(7, 8, d(-1), d(2), "in", "Booking.com"); await pay(r5.id, r5.total, "Transfer", at(d(-1), 14));
    void r1; void r3; void r5;
    // Arriving today and coming up
    const a1 = await book(5, 2, T, d(2), "booked", "Website"); await pay(a1.id, a1.total, "Online", at(d(-1), 21));
    const a2 = await book(6, 6, T, d(5), "booked", "WhatsApp"); await pay(a2.id, 200000, "Transfer", at(d(-2), 11));
    const a3 = await book(8, 4, d(1), d(4), "booked", "Website"); await pay(a3.id, a3.total, "Online", at(d(-3), 20));
    await book(9, 3, d(3), d(6), "booked", "Phone");

    // Housekeeping: Apartment 4 being cleaned after this morning's check-out
    await ctx.db.patch(A(4)._id, { state: "cleaning" });
    await ctx.db.insert("tasks", { aptId: A(4)._id, kind: "Checkout clean", staffId: hk2, items: CHECKOUT_LIST.map((t, i) => ({ t, done: i < 4 })), status: "doing", at: at(T, 9, 10) });
    await ctx.db.insert("tasks", { aptId: A(1)._id, kind: "Daily clean", staffId: hk1, items: DAILY_LIST.map((t) => ({ t, done: false })), status: "todo", at: at(T, 8) });
    await ctx.db.insert("tasks", { aptId: A(8)._id, kind: "Daily clean", staffId: hk1, items: DAILY_LIST.map((t) => ({ t, done: true })), status: "done", at: at(T, 8), doneAt: at(T, 10, 5) });
    await ctx.db.insert("tasks", { aptId: A(3)._id, kind: "Daily clean", staffId: hk2, items: DAILY_LIST.map((t) => ({ t, done: false })), status: "todo", at: at(T, 8) });

    // Gate log
    await ctx.db.insert("log", { kind: "Handover", text: "Quiet night. Gate light near Apartment 6 is flickering. Penthouse guest came back at 1:10am.", staffId: sec2, at: at(T, 6, 55) });
    await ctx.db.insert("log", { kind: "Shift", text: "Musa Danjuma started day shift", staffId: sec1, at: at(T, 7, 0) });
    await ctx.db.insert("log", { kind: "Departure", text: "Kemi Adeyemi went out (Apartment 7)", staffId: sec1, at: at(T, 8, 20) });
    await ctx.db.insert("log", { kind: "Visitor", text: "Peter Ali visiting Penthouse · delivery", staffId: sec1, at: at(T, 9, 55), visitor: "Peter Ali", out: at(T, 10, 5) });
    await ctx.db.insert("log", { kind: "Vehicle", text: "ABC 123 XY · Toyota Camry · Apartment 3 guest", staffId: sec1, at: at(T, 10, 30) });
    await ctx.db.insert("log", { kind: "Arrival", text: "Ibrahim Musa arrived (Apartment 2)", staffId: sec1, at: at(T, 11, 0), resId: a1.id });
    await ctx.db.insert("log", { kind: "Problem", text: "Apartment 3: shower is dripping", staffId: hk2, at: at(T, 10, 45) });

    // Expenses: one waits for the Director
    for (const [cat, what, amount, day, status] of [["Diesel", "Generator diesel, 400 litres", 180000, d(-6), "approved"], ["Guest supplies", "Toiletries and drinking water", 46500, d(-4), "approved"],
      ["Administration", "Internet subscription", 35000, d(-10), "approved"], ["Maintenance", "Plumber: Apartment 3 shower", 22000, d(-2), "approved"], ["Laundry", "Laundry service, 3 bags", 18000, d(-1), "approved"],
      ["Maintenance", "Replace AC unit in Apartment 7", 185000, T, "pending"]] as const)
      await ctx.db.insert("expenses", { cat, what, amount, day, status, by: mgr });

    // Who did what today
    for (const [s, text, h, m] of [[mgr, "Recorded ₦80,000 from Amaka Obi", 9, 40], [hk2, "Started cleaning Apartment 4", 9, 10], [hk1, "Finished cleaning Penthouse", 10, 5], [sec1, "Logged Ibrahim Musa arriving", 11, 0]] as const)
      await ctx.db.insert("activity", { staffId: s, text, at: at(T, h, m) });
    for (const [to, text] of [["Guest · Funke Alade", "Hi Funke, your Apartment 6 stay starts today. Check-in is from 2:00pm."], ["Guest · Ibrahim Musa", "Hi Ibrahim, your Apartment 2 stay starts today. Check-in is from 2:00pm."]])
      await ctx.db.insert("messages", { to, phone: "0903 295 0785", text, at: at(T, 8), status: "queued" });

    const set = await ctx.db.query("settings").first();
    if (set) await ctx.db.patch(set._id, { nextRef: ref });
    return `Loaded sample data: ${apts.length} apartments, ${G.length} guests, ${ref - 1001} bookings.`;
  },
});
