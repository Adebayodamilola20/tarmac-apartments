"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ExpenseRow } from "@/components/ExpenseRow";
import { Card, Count, PageHead, Pill } from "@/components/ui";
import { fd, first, initials, longDate, N, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

const STATUS_TXT: Record<string, string> = { occupied: "Occupied", ready: "Ready", cleaning: "Being cleaned", maintenance: "Maintenance" };
const STATUS_DOT: Record<string, string> = { occupied: "occ", ready: "ready", cleaning: "clean", maintenance: "maint" };
const greeting = () => { const h = +new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", hour12: false }).format(new Date()); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const short = (n: string) => n.replace("Apartment", "Apt");

// The Director's dashboard: what's occupied, money in, who's arriving, what's ready, what staff are doing.
export default function Overview() {
  const { token } = useSession();
  const o = useQuery(api.director.overview, { token });
  if (!o) return <><PageHead title={greeting()} sub={longDate()} /><p className="loading">Loading…</p></>;
  const pct = o.total ? Math.round((o.occupied / o.total) * 100) : 0;
  return (
    <>
      <PageHead title={greeting()} sub={longDate()} />
      <section className="hero">
        <div className="hero-top">
          <div><p className="muted small">Apartments occupied tonight</p><div className="big">{o.occupied}<span> of {o.total}</span></div></div>
          <p className="muted small">{pct}% occupied · {o.ready} ready for guests</p>
        </div>
        <div className="meter"><i style={{ width: `${pct}%` }} /></div>
        <div className="kpis k4">
          <div><span>Money in today</span><b>{N(o.money.today)}</b></div>
          <div><span>This month</span><b>{N(o.money.month)}</b></div>
          <div><span>Owed by guests</span><b>{N(o.money.owed)}</b></div>
          <div><span>Caution deposits held</span><b>{N(o.money.held)}</b></div>
        </div>
      </section>
      {o.pending.length ? <Card title="Waiting for your approval" right={<Count>{N(o.pending.reduce((s, e) => s + e.amount, 0))}</Count>} style={{ marginTop: 14 }}>{o.pending.map((e) => <ExpenseRow key={e._id} e={e} canApprove />)}</Card> : null}
      <div className="grid">
        <Card title="Arriving today" right={<Count>{o.arriving.length}</Count>}>
          {o.arriving.length ? o.arriving.map((r) => (
            <div className="row" key={r._id}><div className="av">{initials(r.guest)}</div>
              <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · {r.nights} night{r.nights > 1 ? "s" : ""}{r.balance ? <> · <span className="owe">owes {N(r.balance)}</span></> : null}</div></div>
              {r.status === "in" ? <Pill cls="ok">Checked in</Pill> : r.atGate ? <Pill cls="late">At the gate</Pill> : <Pill cls="idle">Expected</Pill>}</div>
          )) : <p className="empty">No arrivals today.</p>}
        </Card>
        <Card title="Leaving today" right={<Count>{o.leaving.length}</Count>}>
          {o.leaving.length ? o.leaving.map((r) => (
            <div className="row" key={r._id}><div className="av">{initials(r.guest)}</div>
              <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt}{r.balance ? <> · <span className="owe">owes {N(r.balance)}</span></> : null}</div></div>
              {r.status === "out" ? <Pill cls="ok">Checked out</Pill> : r.overdue ? <Pill cls="bad">Overdue · due by 12:00</Pill> : <Pill cls="late">Still in</Pill>}</div>
          )) : <p className="empty">Nobody leaves today.</p>}
        </Card>
        <Card title="Apartments" right={<Count>{o.ready} ready</Count>}>
          {o.apartments.length ? <div className="aptlist">{o.apartments.map((a) => <div className="apt" key={a._id}><b>{short(a.name)}</b><span className="tiny muted"><i className={`dot ${STATUS_DOT[a.status]}`} />{STATUS_TXT[a.status]}</span></div>)}</div> : <p className="empty">No apartments yet.</p>}
        </Card>
        <Card title="Your staff right now">
          {o.people.length ? o.people.map((s) => (
            <div className="row" key={s._id}><div className="av">{initials(s.name)}</div>
              <div className="main"><div className="t">{s.name}</div><div className="s">{"shiftSince" in s && s.shiftSince ? `On shift since ${tm(s.shiftSince)} · ` : ""}{s.line}{"lastAt" in s && s.lastAt ? ` · ${tm(s.lastAt)}` : ""}</div></div>
              <Pill cls={s.state === "Working" || s.state === "Active" || s.state === "On shift" ? "ok" : s.state === "Next job" ? "late" : "idle"}>{s.state}</Pill></div>
          )) : <p className="empty">No staff added yet.</p>}
        </Card>
        <Card title="Money owed" right={<Count>{N(o.money.owed)}</Count>}>
          {o.owing.length ? o.owing.map((r) => <div className="row" key={r._id}><div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · {fd(r.from)} – {fd(r.to)}</div></div><b>{N(r.balance)}</b></div>) : <p className="empty">Nobody owes anything.</p>}
        </Card>
        <Card title="Reported today" right={<Count>{o.reported.length}</Count>}>
          {o.reported.length ? o.reported.map((l) => <div className="row" key={l._id}><div className="main"><div className="t">{l.text}</div><div className="s">{first(l.who)} · {tm(l.at)}</div></div><Pill cls={l.kind === "Incident" ? "bad" : "late"}>{l.kind}</Pill></div>) : <p className="empty">No incidents or problems today.</p>}
        </Card>
      </div>
    </>
  );
}
