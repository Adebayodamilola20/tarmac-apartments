// Display helpers, same wording and formats as the prototype.

export const N = (n: number) => (n < 0 ? "−" : "") + "₦" + Math.abs(Math.round(n)).toLocaleString("en-NG");

export const fd = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const fdw = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const longDate = () =>
  new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" });

export const initials = (n: string) =>
  n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export const first = (n: string) => n.split(" ")[0];

export const num = (v: string) => Math.max(0, parseInt(String(v || "").replace(/\D/g, "")) || 0);

// Pulls the readable message out of a Convex error.
export const errText = (e: unknown) => {
  const d = (e as { data?: unknown })?.data;
  if (typeof d === "string") return d;
  return "Something went wrong. Please try again.";
};

export const tm = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms)).replace(/\s/g, "").toLowerCase();

export const dayOf = (ms: number) => new Date(ms + 3600e3).toISOString().slice(0, 10);
