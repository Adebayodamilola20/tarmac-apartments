"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { Desk, type DeskAction } from "@/components/Desk";
import { NewReservation, type Prefill } from "@/components/NewReservation";
import { Card, Count, Icon, PageHead, Pill } from "@/components/ui";
import { first, initials, longDate, N, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

const LOGCLS: Record<string, "ok" | "idle" | "bad" | "late" | "dark"> = { Arrival: "ok", Departure: "idle", Visitor: "idle", Vehicle: "idle", Incident: "bad", Problem: "late", Shift: "idle", Handover: "dark" };

export default function Today() {
  const { token } = useSession();
  const t = useQuery(api.frontdesk.today, { token });
  const [desk, setDesk] = useState<DeskAction>(null);
  const [pre, setPre] = useState<Prefill>(null);

  return (
    <>
      <PageHead title="Today" sub={longDate()}>
        <button className="btn go" onClick={() => setPre({})}><Icon k="plus" />New reservation</button>
      </PageHead>
      {!t ? <p className="loading">Loading…</p> : <>
        <div className="kpis k5">
          <div><span>Occupied</span><b>{t.kpi.occupied} of {t.kpi.apartments}</b></div>
          <div><span>Still to arrive</span><b>{t.kpi.toArrive}</b></div>
          <div><span>Still to leave</span><b>{t.kpi.toLeave}</b></div>
          <div><span>Ready for guests</span><b>{t.kpi.ready}</b></div>
          <div><span>Owed by guests</span><b>{N(t.kpi.owed)}</b></div>
        </div>
        <div className="grid two">
          <Card title="Arrivals" right={<Count>Check-in from {t.checkIn}</Count>}>
            {t.arrivals.length ? t.arrivals.map((r) => (
              <div className="row" key={r._id}>
                <div className="av">{initials(r.guest)}</div>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · {r.nights} night{r.nights > 1 ? "s" : ""} · {r.balance ? <span className="owe">owes {N(r.balance)}</span> : "paid"}</div></div>
                <div className="end">{r.status === "in" ? <Pill cls="ok">Checked in</Pill> : <>{r.atGate ? <Pill cls="late">At the gate</Pill> : null}<button className="btn dark sm" data-checkin={r.ref} onClick={() => setDesk({ kind: "checkin", resId: r._id })}>Check in</button></>}</div>
              </div>
            )) : <p className="empty">No arrivals today.</p>}
          </Card>
          <Card title="Departures" right={<Count>Check-out by {t.checkOut}</Count>}>
            {t.departures.length ? t.departures.map((r) => (
              <div className="row" key={r._id}>
                <div className="av">{initials(r.guest)}</div>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · {r.balance ? <span className="owe">owes {N(r.balance)}</span> : "paid"}</div></div>
                <div className="end">{r.status === "out" ? <Pill cls="ok">Checked out</Pill> : <>{r.overdue ? <Pill cls="bad">Overdue</Pill> : null}<button className="btn dark sm" data-checkout={r.ref} onClick={() => setDesk({ kind: "checkout", resId: r._id })}>Check out</button></>}</div>
              </div>
            )) : <p className="empty">Nobody leaves today.</p>}
          </Card>
          <Card title="Housekeeping">
            {t.tasks.length ? t.tasks.map((k) => (
              <div className="row" key={k._id}>
                <div className="main"><div className="t">{k.apt} · {k.kind}</div><div className="s">{first(k.who)} · {k.done} of {k.of} done</div><div className="prog"><i style={{ width: `${(k.done / k.of) * 100}%` }} /></div></div>
                {k.status === "doing" ? <Pill cls="late">In progress</Pill> : <Pill cls="idle">Waiting</Pill>}
              </div>
            )) : <p className="empty">All apartments are clean.</p>}
          </Card>
          <Card title="From the gate" right={<Count>Security log</Count>}>
            {t.gate.length ? t.gate.map((l) => (
              <div className="row" key={l._id}>
                <div className="main"><div className="t">{l.text}</div><div className="s">{first(l.who)} · {tm(l.at)}{l.visitor ? (l.out ? ` · left ${tm(l.out)}` : " · still on site") : ""}{l.action ? ` · Action: ${l.action}` : ""}</div></div>
                <Pill cls={LOGCLS[l.kind] ?? "idle"}>{l.kind}</Pill>
              </div>
            )) : <p className="empty">Nothing logged yet.</p>}
          </Card>
          {t.problems.length ? (
            <Card title="Problems reported" right={<Count>{t.problems.length}</Count>}>
              {t.problems.map((l) => (
                <div className="row" key={l._id}>
                  <div className="main"><div className="t">{l.text}</div><div className="s">{first(l.who)} · {tm(l.at)}</div></div>
                  <Pill cls={LOGCLS[l.kind] ?? "idle"}>{l.kind}</Pill>
                </div>
              ))}
            </Card>
          ) : null}
        </div>
        {t.kpi.apartments === 0 ? <p className="note"><Icon k="info" /><span>No apartments yet. <Link href="/apartments">Add them on the Apartments page.</Link></span></p> : null}
      </>}
      <Desk action={desk} onClose={() => setDesk(null)} />
      <NewReservation pre={pre} onClose={() => setPre(null)} />
    </>
  );
}
