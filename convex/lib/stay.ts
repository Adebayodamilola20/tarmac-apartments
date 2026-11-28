// Date and price rules shared by the server and the browser, so both always agree.
// Everything is Africa/Lagos time: UTC+1 all year, no daylight saving.

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

export const lagosToday = (now = Date.now()) => new Date(now + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
export const lagosHour = (now = Date.now()) => new Date(now + LAGOS_OFFSET_MS).getUTCHours();

export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));

export const addDays = (s: string, n: number) => {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const nightsOf = (from: string, to: string) =>
  Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 864e5);

// Friday and Saturday nights are weekend nights.
export const isWknd = (d: string) => {
  const w = new Date(d + "T12:00:00Z").getUTCDay();
  return w === 5 || w === 6;
};

export type Rates = { rate: number; wknd: number };

export const nightRate = (a: Rates, d: string) => (isWknd(d) ? a.wknd : a.rate);

export const stayCost = (a: Rates, from: string, to: string) => {
  let s = 0;
  for (let d = from; d < to; d = addDays(d, 1)) s += nightRate(a, d);
  return s;
};

export const priceBreakdown = (a: Rates, from: string, to: string) => {
  let weekday = 0, weekend = 0;
  for (let d = from; d < to; d = addDays(d, 1)) if (isWknd(d)) weekend++; else weekday++;
  return { weekday, weekend, total: weekday * a.rate + weekend * a.wknd };
};

// Two stays clash when they share a night. A check-out day can be someone else's check-in day.
export const overlaps = (a: { from: string; to: string }, b: { from: string; to: string }) =>
  a.from < b.to && b.from < a.to;

export const isLive = (status: string) => status === "booked" || status === "in";

export const SOURCES = ["WhatsApp", "Phone", "Walk-in", "Website", "Airbnb", "Booking.com"] as const;
export type Source = (typeof SOURCES)[number];

export const TEST_PHONE = "0903 295 0785";
