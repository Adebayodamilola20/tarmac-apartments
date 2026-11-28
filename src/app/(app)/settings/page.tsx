"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { Card, Icon, PageHead, Pill, Sheet, useToast } from "@/components/ui";
import { dayOf, errText, fd, num, tm } from "@/lib/format";
import { TEST_PHONE } from "@convex/lib/stay";
import { useSession } from "@/lib/session";

const ROLES = [
  { role: "housekeeper", title: "Housekeeper" },
  { role: "security", title: "Security (day)" },
  { role: "security", title: "Security (night)" },
] as const;

export default function Settings() {
  const { token } = useSession();
  const toast = useToast();
  const staff = useQuery(api.auth.listStaff, { token });
  const apts = useQuery(api.apartments.list, { token });
  const saveRates = useMutation(api.apartments.saveRates);
  const [rates, setRates] = useState<Record<string, { rate: string; wknd: string }>>({});
  const [adding, setAdding] = useState(false);

  // Each box shows the saved price until the manager types a change.
  const val = (a: { _id: string; rate: number; wknd: number }, k: "rate" | "wknd") => rates[a._id]?.[k] ?? String(a[k]);
  const edit = (a: { _id: string; rate: number; wknd: number }, k: "rate" | "wknd", v: string) =>
    setRates({ ...rates, [a._id]: { rate: val(a, "rate"), wknd: val(a, "wknd"), [k]: v } });

  const save = async () => {
    if (!apts) return;
    try {
      await saveRates({ token, rates: apts.map((a) => ({ aptId: a._id, rate: num(val(a, "rate")), wknd: num(val(a, "wknd")) })) });
      setRates({});
      toast("Rates saved", "New bookings use these prices.");
    } catch (e) {
      toast(errText(e));
    }
  };

  return (
    <>
      <PageHead title="Staff & settings" sub="Each person signs in with their own account and only sees their own work.">
        <button className="btn go" onClick={() => setAdding(true)}><Icon k="plus" />Add staff</button>
      </PageHead>
      <section className="card scrollx">
        <table className="tbl stack">
          <thead><tr><th>Name</th><th>Role</th><th>Sign-in email</th><th>What they can see</th></tr></thead>
          <tbody>
            {staff?.map((s) => (
              <tr key={s._id}><td><b>{s.name}</b></td><td>{s.title}</td><td data-l="Email">{s.email}</td><td className="muted">{s.access}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="grid two">
        <Rules />
        <Card title="Nightly rates" right={<button className="btn dark sm" onClick={save}>Save rates</button>}>
          {apts?.length === 0 ? <p className="empty">No apartments yet. Add them on the Apartments page.</p> : null}
          {apts?.map((a) => (
            <div className="setrow" key={a._id}>
              <div><b>{a.name}</b><p className="small muted">{a.type}</p></div>
              <div className="rates">
                <label>Weekday<input className="num" inputMode="numeric" value={val(a, "rate")} onChange={(e) => edit(a, "rate", e.target.value)} /></label>
                <label>Fri & Sat<input className="num" inputMode="numeric" value={val(a, "wknd")} onChange={(e) => edit(a, "wknd", e.target.value)} /></label>
              </div>
            </div>
          ))}
        </Card>
        <Outbox />
      </div>
      <Sheet open={adding} onClose={() => setAdding(false)}>
        {adding ? <AddStaff onDone={() => setAdding(false)} /> : null}
      </Sheet>
    </>
  );
}

function AddStaff({ onDone }: { onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const add = useAction(api.auth.addStaff);
  const [name, setName] = useState("");
  const [pick, setPick] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const r = ROLES[pick];
      await add({ token, name, role: r.role, title: r.title, email, password });
      onDone();
      toast(`${name.trim()} can now sign in`, `Give them their email and password.`);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2>Add staff</h2>
      <p className="small muted">They sign in with this email and password, and only see their own work.</p>
      <label className="field"><span>Full name</span><input id="sname" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Role</span>
        <select id="srole" value={pick} onChange={(e) => setPick(+e.target.value)}>{ROLES.map((r, i) => <option key={i} value={i}>{r.title}</option>)}</select>
      </label>
      <label className="field"><span>Email</span><input id="semail" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field"><span>Password (at least 8 characters)</span><input id="spass" type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onDone}>Cancel</button>
        <button className="btn go" id="ssave" disabled={busy} onClick={submit}>{busy ? "Adding…" : "Add staff"}</button>
      </div>
    </>
  );
}

function Rules() {
  const { token } = useSession();
  const toast = useToast();
  const r = useQuery(api.settings.rules, { token });
  const save = useMutation(api.settings.saveRules);
  const [edit, setEdit] = useState<{ fullPayFirst?: boolean; caution?: string; approvalLimit?: string }>({});
  if (!r) return <Card title="Rules"><p className="loading">Loading…</p></Card>;
  const full = edit.fullPayFirst ?? r.fullPayFirst;
  const caution = edit.caution ?? String(r.caution);
  const limit = edit.approvalLimit ?? String(r.approvalLimit);
  const submit = async () => {
    try {
      await save({ token, fullPayFirst: full, caution: num(caution), approvalLimit: num(limit) });
      setEdit({});
      toast("Rules saved");
    } catch (e) { toast(errText(e)); }
  };
  return (
    <Card title="Rules" right={<button className="btn dark sm" onClick={submit}>Save</button>}>
      <div className="setrow"><div><b>Full payment before check-in</b><p className="small muted">Keys can&apos;t be handed over while a balance is owed.</p></div><button className="toggle" role="switch" aria-checked={full} aria-label="Full payment before check-in" onClick={() => setEdit({ ...edit, fullPayFirst: !full })} /></div>
      <div className="setrow"><div><b>Caution deposit</b><p className="small muted">Collected at check-in, refunded at check-out after inspection.</p></div><input className="num" inputMode="numeric" value={caution} onChange={(e) => setEdit({ ...edit, caution: e.target.value })} aria-label="Caution deposit" /></div>
      <div className="setrow"><div><b>Expenses needing approval</b><p className="small muted">Anything above this waits for the Director.</p></div><input className="num" inputMode="numeric" value={limit} onChange={(e) => setEdit({ ...edit, approvalLimit: e.target.value })} aria-label="Approval limit" /></div>
      <div className="setrow"><div><b>Check-in / check-out</b><p className="small muted">Recommended times until management confirms.</p></div><span>{r.checkIn} / {r.checkOut}</span></div>
      <div className="setrow"><div><b>Cancellation policy</b><p className="small muted">More than 72 hours before arrival: full refund. Within 72 hours: 50%. On the day: no refund. (Draft until management approves.)</p></div></div>
    </Card>
  );
}

function Outbox() {
  const { token } = useSession();
  const ms = useQuery(api.settings.outbox, { token });
  return (
    <Card title="Messages" right={<Pill cls="late">Test mode</Pill>}>
      <p className="small muted" style={{ marginBottom: 6 }}>Guest and staff messages wait here. While testing, every WhatsApp and SMS goes to {TEST_PHONE}. Sending starts in Stage 5.</p>
      {ms?.length ? ms.map((m) => (
        <div className="row" key={m._id}><div className="main"><div className="t">{m.text}</div><div className="s">{m.to} · {fd(dayOf(m.at))}, {tm(m.at)}</div></div></div>
      )) : <p className="empty">No messages yet.</p>}
    </Card>
  );
}
