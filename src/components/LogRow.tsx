import { Pill } from "@/components/ui";
import { first, tm } from "@/lib/format";

const LOGCLS: Record<string, "ok" | "idle" | "bad" | "late" | "dark"> = { Arrival: "ok", Departure: "idle", Visitor: "idle", Vehicle: "idle", Incident: "bad", Problem: "late", Shift: "idle", Handover: "dark" };

export function LogRow({ l }: { l: { kind: string; text: string; at: number; who: string; out?: number | null; visitor?: string | null; action?: string | null } }) {
  return (
    <div className="row">
      <div className="main"><div className="t">{l.text}</div><div className="s">{first(l.who)} · {tm(l.at)}{l.visitor ? (l.out ? ` · left ${tm(l.out)}` : " · still on site") : ""}{l.action ? ` · Action: ${l.action}` : ""}</div></div>
      <Pill cls={LOGCLS[l.kind] ?? "idle"}>{l.kind}</Pill>
    </div>
  );
}
