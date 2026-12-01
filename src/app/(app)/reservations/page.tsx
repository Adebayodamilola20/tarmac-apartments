"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { lagosHour, lagosToday, nightsOf } from "@convex/lib/stay";
import Link from "next/link";
import { Desk, type DeskAction } from "@/components/Desk";
import { NewReservation, type Prefill } from "@/components/NewReservation";
import { Icon, PageHead, Pill } from "@/components/ui";
import { fd, N } from "@/lib/format";
import { useSession } from "@/lib/session";

const TABS = [["upcoming", "Upcoming"], ["in", "In house"], ["past", "Past"], ["all", "All"]] as const;
type Tab = (typeof TABS)[number][0];

function ResPill({ r, today }: { r: { status: string; from: string; to: string }; today: string }) {
  if (r.status === "cancelled") return <Pill cls="idle">Cancelled</Pill>;
  if (r.status === "out") return <Pill cls="idle">Checked out</Pill>;
  if (r.status === "in") {
    const overdue = r.to < today || (r.to === today && lagosHour() >= 12);
    return overdue ? <Pill cls="bad">Overdue</Pill> : r.to === today ? <Pill cls="late">Leaving today</Pill> : <Pill cls="ok">In house</Pill>;
  }
  if (r.from === today) return <Pill cls="dark">Arriving today</Pill>;
  return <Pill cls="idle">Booked</Pill>;
}

export default function Reservations() {
  const { token, me } = useSession();
  const [tab, setTab] = useState<Tab>("upcoming");
  const [pre, setPre] = useState<Prefill>(null);
  const [desk, setDesk] = useState<DeskAction>(null);
  const canAct = (me?.role === "manager" || me?.role === "director");
  const data = useQuery(api.reservations.list, { token, tab });
  const today = lagosToday();

  return (
    <>
      <PageHead title="Reservations" sub={data ? `${data.active} active booking${data.active === 1 ? "" : "s"}` : " "}>
        {(me?.role === "manager" || me?.role === "director") ? <button className="btn go" onClick={() => setPre({})}><Icon k="plus" />New reservation</button> : null}
      </PageHead>
      <div className="tabs" role="group">
        {TABS.map(([k, t]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      <section className="card scrollx" style={{ marginTop: 14 }}>
        {!data ? <p className="loading">Loading…</p> : data.rows.length ? (
          <table className="tbl stack">
            <thead><tr><th>Guest</th><th>Apartment</th><th>Dates</th><th className="r">Total</th><th className="r">Balance</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r._id}>
                  <td><b>{r.guest}</b><div className="ref">{r.ref} · {r.source}</div></td>
                  <td>{r.apt}</td>
                  <td>{fd(r.from)} – {fd(r.to)} <span className="muted small">· {nightsOf(r.from, r.to)}n</span></td>
                  <td className="r" data-l="Total">{N(r.total)}</td>
                  <td className="r" data-l="Balance">{r.balance ? <span className="owe">{N(r.balance)}</span> : <span className="muted">{r.status === "cancelled" ? "—" : "Paid"}</span>}</td>
                  <td><ResPill r={r} today={today} /></td>
                  <td>
                    <div className="acts">
                      {canAct && r.status === "booked" && r.from <= today ? <button className="btn dark sm" onClick={() => setDesk({ kind: "checkin", resId: r._id })}>Check in</button> : null}
                      {canAct && r.status === "in" ? <button className="btn dark sm" onClick={() => setDesk({ kind: "checkout", resId: r._id })}>Check out</button> : null}
                      {canAct && r.balance ? <button className="btn plain sm" onClick={() => setDesk({ kind: "pay", resId: r._id })}>Payment</button> : null}
                      {canAct && r.status === "booked" ? <button className="btn plain sm" onClick={() => setDesk({ kind: "cancel", resId: r._id })}>Cancel</button> : null}
                      {r.paid ? <Link className="btn plain sm" href={`/receipt/${r.ref}`}>Receipt</Link> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">No reservations here.</p>}
      </section>
      <NewReservation pre={pre} onClose={() => setPre(null)} />
      <Desk action={desk} onClose={() => setDesk(null)} />
    </>
  );
}
