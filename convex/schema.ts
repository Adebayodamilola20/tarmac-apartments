import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Mirrors the prototype's data shape (docs/PROTOTYPE.md, "Data shape").
// Stays use "YYYY-MM-DD" strings; events use epoch milliseconds.

export const role = v.union(
  v.literal("director"),
  v.literal("manager"),
  v.literal("housekeeper"),
  v.literal("security"),
);

export const aptState = v.union(v.literal("ready"), v.literal("cleaning"), v.literal("maintenance"));

export const resStatus = v.union(
  v.literal("booked"),
  v.literal("in"),
  v.literal("out"),
  v.literal("cancelled"),
);

export const source = v.union(
  v.literal("WhatsApp"),
  v.literal("Phone"),
  v.literal("Walk-in"),
  v.literal("Website"),
  v.literal("Airbnb"),
  v.literal("Booking.com"),
);

export const payMethod = v.union(
  v.literal("Transfer"),
  v.literal("POS"),
  v.literal("Cash"),
  v.literal("Online"),
  v.literal("From caution"),
  v.literal("Refund"),
);

export default defineSchema({
  staff: defineTable({
    name: v.string(),
    role,
    title: v.string(), // shown to people, e.g. "Security (night)"
    email: v.string(), // lower-case
    passwordHash: v.string(),
    salt: v.string(),
    failedTries: v.number(),
    lockedUntil: v.optional(v.number()),
    active: v.boolean(),
  }).index("by_email", ["email"]),

  sessions: defineTable({
    staffId: v.id("staff"),
    tokenHash: v.string(),
    expiresAt: v.number(),
  })
    .index("by_token", ["tokenHash"])
    .index("by_staff", ["staffId"]),

  apartments: defineTable({
    code: v.string(), // "A1"
    name: v.string(),
    type: v.string(),
    rate: v.number(), // weekday night
    wknd: v.number(), // Friday and Saturday nights
    state: aptState, // "occupied" is derived from a checked-in booking
    sort: v.number(),
  }).index("by_sort", ["sort"]),

  guests: defineTable({
    name: v.string(),
    phone: v.string(),
    idType: v.optional(v.string()),
    idNo: v.optional(v.string()),
  }).index("by_phone", ["phone"]),

  reservations: defineTable({
    ref: v.string(), // "TLA-1001"
    guestId: v.id("guests"),
    aptId: v.id("apartments"),
    from: v.string(),
    to: v.string(),
    status: resStatus,
    source,
    price: v.number(), // the stay's price when it was booked; later rate changes don't touch it
    extra: v.number(), // damage or extras added at check-out
    extraWhat: v.optional(v.string()),
    inAt: v.optional(v.number()),
    outAt: v.optional(v.number()),
    createdAt: v.number(),
    createdBy: v.optional(v.id("staff")),
    caution: v.number(),
    cautionState: v.optional(v.union(v.literal("held"), v.literal("refunded"))),
    cautionRefund: v.optional(v.number()),
  })
    .index("by_ref", ["ref"])
    .index("by_apt", ["aptId", "to"])
    .index("by_status", ["status"])
    .index("by_guest", ["guestId"]),

  payments: defineTable({
    resId: v.id("reservations"),
    amount: v.number(), // negative = refund
    method: payMethod,
    at: v.number(),
    by: v.optional(v.id("staff")),
    paystackRef: v.optional(v.string()),
  })
    .index("by_res", ["resId"])
    .index("by_at", ["at"]),

  tasks: defineTable({
    aptId: v.id("apartments"),
    kind: v.union(v.literal("Checkout clean"), v.literal("Daily clean")),
    staffId: v.optional(v.id("staff")), // empty until a housekeeper is added
    items: v.array(v.object({ t: v.string(), done: v.boolean() })),
    status: v.union(v.literal("todo"), v.literal("doing"), v.literal("done")),
    at: v.number(),
    doneAt: v.optional(v.number()),
  })
    .index("by_staff", ["staffId", "status"])
    .index("by_apt", ["aptId", "status"]),

  log: defineTable({
    kind: v.union(
      v.literal("Arrival"),
      v.literal("Departure"),
      v.literal("Visitor"),
      v.literal("Vehicle"),
      v.literal("Incident"),
      v.literal("Problem"),
      v.literal("Shift"),
      v.literal("Handover"),
    ),
    text: v.string(),
    staffId: v.id("staff"),
    at: v.number(),
    resId: v.optional(v.id("reservations")),
    visitor: v.optional(v.string()),
    out: v.optional(v.number()),
    action: v.optional(v.string()),
  }).index("by_at", ["at"]),

  expenses: defineTable({
    cat: v.string(),
    what: v.string(),
    amount: v.number(),
    day: v.string(),
    status: v.union(v.literal("approved"), v.literal("pending"), v.literal("rejected")),
    by: v.id("staff"),
  }).index("by_day", ["day"]),

  // Outbox. In test mode every message goes to the test number (CLAUDE.md).
  messages: defineTable({
    to: v.string(), // who it is meant for, e.g. "Guest · Funke Alade"
    phone: v.string(), // where it is actually sent
    text: v.string(),
    at: v.number(),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
  }).index("by_at", ["at"]),

  // Who did what (audit trail).
  activity: defineTable({
    staffId: v.id("staff"),
    text: v.string(),
    at: v.number(),
  }).index("by_at", ["at"]),

  settings: defineTable({
    fullPayFirst: v.boolean(),
    caution: v.number(),
    approvalLimit: v.number(),
    checkIn: v.string(),
    checkOut: v.string(),
    nextRef: v.number(),
  }),
});
