"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@convex/_generated/api";
import { LogRow } from "@/components/LogRow";
import { Card, Count, Icon, PageHead, Sheet, useToast } from "@/components/ui";
import { errText, first, initials, longDate, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

type Form = "visitor" | "incident" | "handover" | null;

// "2h 14m" from milliseconds
const dur = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };

// Security: kept simple, three buttons plus Arrived / Left for expected guests.
export default function Gate() {
  const { token } = useSession();
  const toast = useToast();
  const g = useQuery(api.security.gate, { token });
  const arrived = useMutation(api.security.arrived);
  const left = useMutation(api.security.left);
  const visitorOut = useMutation(api.security.visitorOut);
  const startShift = useMutation(api.security.startShift);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const [form, setForm] = useState<Form>(null);
  const run = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast(errText(e)); } };
  return (
    <>
      <PageHead title={g ? `${first(g.me.name)}, ${g.me.title.replace(/^Security\s*\(?|\)?$/g, "").trim() || "on duty"}` : " "} sub={longDate()} />
      {g ? (
        <section className="hero shiftcard">
          {g.shiftSince ? <>
            <div className="hero-top">
              <div><p className="muted small">On shift</p><div className="big" id="shift-time">{dur(now - g.shiftSince)}</div></div>
              <p className="muted small">Since {tm(g.shiftSince)}</p>
            </div>
            <div className="actions" style={{ marginTop: 18 }}>
              <button className="btn go" id="g-visitor" onClick={() => setForm("visitor")}><Icon k="plus" />Log a visitor</button>
              <button className="btn plain" id="g-incident" onClick={() => setForm("incident")}>Report a problem</button>
              <button className="btn plain" id="g-handover" onClick={() => setForm("handover")}>End my shift</button>
            </div>
          </> : <>
            <div className="hero-top">
              <div><p className="muted small">You&apos;re off duty</p><div className="big" style={{ fontSize: "clamp(30px,4vw,44px)" }}>Start your shift to begin</div></div>
            </div>
            <div className="actions" style={{ marginTop: 18 }}>
              <button className="btn go" id="g-start" onClick={() => run(async () => { await startShift({ token }); toast("Shift started", "The timer is running."); })}>Start my shift</button>
            </div>
          </>}
        </section>
      ) : null}
      {!g ? <p className="loading">Loading…</p> : <>
        {g.handover ? <Card title={`Handover from ${first(g.handover.who)}`} right={<Count>{tm(g.handover.at)}</Count>} style={{ marginTop: 14 }}><p>{g.handover.text}</p></Card> : null}
        <div className="grid">
          <Card title="Guests expected" right={<Count>{g.expected.length}</Count>}>
            {g.expected.length ? g.expected.map((r) => (
              <div className="row" key={r._id}>
                <div className="av">{initials(r.guest)}</div>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt}{r.phone ? ` · ${r.phone}` : ""}</div></div>
                <button className="btn go sm" onClick={() => run(async () => { const n = await arrived({ token, resId: r._id }); toast(`${n} arrived`, "The manager can see they're at the gate."); })}>Arrived</button>
              </div>
            )) : <p className="empty">Everyone expected today has arrived.</p>}
          </Card>
          <Card title="Leaving today" right={<Count>{g.leaving.length}</Count>}>
            {g.leaving.length ? g.leaving.map((r) => (
              <div className="row" key={r._id}>
                <div className="av">{initials(r.guest)}</div>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · {r.status === "out" ? "checked out at the desk" : <span className="owe">not checked out yet</span>}</div></div>
                <button className="btn plain sm" onClick={() => run(async () => { const x = await left({ token, resId: r._id }); toast(`${x.guest} left`, x.warned ? "They hadn't checked out at the desk. The manager has been told." : ""); })}>Left</button>
              </div>
            )) : <p className="empty">Nobody else leaving today.</p>}
          </Card>
          <Card title="Visitors on site" right={<Count>{g.visitors.length}</Count>}>
            {g.visitors.length ? g.visitors.map((l) => (
              <div className="row" key={l._id}>
                <div className="main"><div className="t">{l.text}</div><div className="s">In since {tm(l.at)}</div></div>
                <button className="btn plain sm" onClick={() => run(async () => { await visitorOut({ token, logId: l._id }); toast(`${l.visitor} left`); })}>Left</button>
              </div>
            )) : <p className="empty">No visitors inside right now.</p>}
          </Card>
          <Card title="Today's log" right={<Count>{g.log.length}</Count>}>
            {g.log.length ? <>{g.log.slice(0, 6).map((l) => <LogRow key={l._id} l={l} />)}{g.log.length > 6 ? <div style={{ marginTop: 10 }}><Link className="btn plain sm" href="/log">See all {g.log.length}</Link></div> : null}</> : <p className="empty">Nothing logged yet.</p>}
          </Card>
        </div>
      </>}
      <Sheet open={form !== null} onClose={() => setForm(null)}>
        {form && g ? <GateForm kind={form} apartments={g.apartments} onDone={() => setForm(null)} /> : null}
      </Sheet>
    </>
  );
}

function GateForm({ kind, apartments, onDone }: { kind: NonNullable<Form>; apartments: string[]; onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const visitor = useMutation(api.security.visitor);
  const incident = useMutation(api.security.incident);
  const endShift = useMutation(api.security.endShift);
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [c, setC] = useState(""); const [d, setD] = useState("");
  const [error, setError] = useState("");
  const save = async () => {
    try {
      if (kind === "visitor") { const n = await visitor({ token, name: a, apt: b, why: c, plate: d }); toast(`${n} logged in`, d ? `Car ${d.toUpperCase()} noted.` : ""); }
      if (kind === "incident") { await incident({ token, what: a, where: b, action: c }); toast("Problem reported", "The manager and the Director can see it."); }
      if (kind === "handover") { const r = await endShift({ token, note: a }); toast(`Shift ended after ${dur(r.minutes * 60000)}`, "The next guard will see your note."); }
      onDone();
    } catch (e) { setError(errText(e)); }
  };
  return (
    <>
      {kind === "visitor" ? <>
        <h2>Log a visitor</h2>
        <label className="field"><span>Name</span><input id="vname" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="field"><span>Visiting</span><select id="vapt" value={b} onChange={(e) => setB(e.target.value)}><option value="">Not for a guest</option>{apartments.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="field"><span>Why</span><input id="vwhy" placeholder="e.g. delivery, visiting a guest" value={c} onChange={(e) => setC(e.target.value)} /></label>
        <label className="field"><span>Car plate (if any)</span><input id="vplate" placeholder="e.g. ABC 123 XY" value={d} onChange={(e) => setD(e.target.value)} /></label>
      </> : kind === "incident" ? <>
        <h2>Report a problem</h2>
        <label className="field"><span>What happened</span><textarea id="itext" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="field"><span>Where</span><input id="iwhere" placeholder="e.g. main gate, Apartment 3" value={b} onChange={(e) => setB(e.target.value)} /></label>
        <label className="field"><span>What you did</span><input id="iaction" value={c} onChange={(e) => setC(e.target.value)} /></label>
      </> : <>
        <h2>End my shift</h2>
        <p className="small muted">Your note shows to the next guard when they start.</p>
        <label className="field"><span>Handover note</span><textarea id="hnote" placeholder="Anything the next guard should know" value={a} onChange={(e) => setA(e.target.value)} /></label>
      </>}
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot"><button className="btn plain" onClick={onDone}>Cancel</button><button className="btn go" id="gsave" onClick={save}>Save</button></div>
    </>
  );
}
