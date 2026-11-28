"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Icon, Sheet, useToast } from "@/components/ui";
import { errText, fd, fdw, first, N, num } from "@/lib/format";
import { useSession } from "@/lib/session";

export type DeskAction = { kind: "checkin" | "checkout" | "pay" | "cancel"; resId: Id<"reservations"> } | null;
type Method = "Transfer" | "POS" | "Cash";

// The front desk pop-ups, same wording and rules as the prototype the MD approved.
export function Desk({ action, onClose }: { action: DeskAction; onClose: () => void }) {
  return (
    <Sheet open={action !== null} onClose={onClose}>
      {action ? <Body key={action.kind + action.resId} action={action} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ action, onClose }: { action: NonNullable<DeskAction>; onClose: () => void }) {
  const { token } = useSession();
  const d = useQuery(api.frontdesk.detail, { token, resId: action.resId });
  if (!d) return <p className="loading">Loading…</p>;
  if (action.kind === "checkin") return <CheckIn d={d} onClose={onClose} />;
  if (action.kind === "checkout") return <CheckOut d={d} onClose={onClose} />;
  if (action.kind === "pay") return <Pay d={d} onClose={onClose} />;
  return <Cancel d={d} onClose={onClose} />;
}

type D = NonNullable<ReturnType<typeof useQuery<typeof api.frontdesk.detail>>>;

const Sum = ({ label, value, cls = "" }: { label: string; value: string; cls?: string }) => (
  <div className={`sum ${cls}`}><span>{label}</span><span>{value}</span></div>
);
const MethodSelect = ({ id, value, set }: { id: string; value: Method; set: (m: Method) => void }) => (
  <select id={id} value={value} onChange={(e) => set(e.target.value as Method)}><option>Transfer</option><option>POS</option><option>Cash</option></select>
);

function useSubmit(onClose: () => void) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); onClose(); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };
  return { error, setError, busy, run };
}

/* ---------- check in ---------- */
function CheckIn({ d, onClose }: { d: D; onClose: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const checkIn = useMutation(api.frontdesk.checkIn);
  const [idType, setIdType] = useState(d.idType || d.idTypes[0]);
  const [idNo, setIdNo] = useState(d.idNo);
  const [amt, setAmt] = useState(String(d.balance));
  const [cau, setCau] = useState(String(d.rules.caution));
  const [method, setMethod] = useState<Method>("Transfer");
  const { error, setError, busy, run } = useSubmit(onClose);
  const blocked = d.aptState !== "ready";

  const submit = () => {
    if (!idNo.trim()) return setError("Enter the guest's ID number. It's kept on their guest record.");
    run(async () => {
      const r = await checkIn({ token, resId: d._id, idType, idNo, amount: d.balance ? num(amt) : 0, caution: num(cau), method });
      toast(`${r.guest} is checked in to ${r.apt}`, `${r.amount ? `${N(r.amount)} recorded. ` : ""}${r.caution ? `${N(r.caution)} caution held.` : ""}`);
    });
  };

  return (
    <>
      <h2>Check in {d.guest}</h2>
      <p className="small muted">{d.apt} · {fdw(d.from)} – {fdw(d.to)} · {d.ref}</p>
      {blocked ? (
        <div className="msg warn"><b>{d.apt} isn&apos;t ready yet.</b> {d.cleaning ? `${d.cleaning.who ? first(d.cleaning.who) + " is cleaning it" : "It's waiting to be cleaned"}: ${d.cleaning.done} of ${d.cleaning.of} done.` : d.aptState === "maintenance" ? "It's marked for maintenance." : ""} Keys can be handed over once it&apos;s marked ready.</div>
      ) : <div className="msg ok"><b>{d.apt} is clean and ready.</b></div>}
      <div className="f2">
        <label className="field"><span>ID type</span><select id="cidt" value={idType} onChange={(e) => setIdType(e.target.value)}>{d.idTypes.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="field"><span>ID number</span><input id="cidn" placeholder="Required" value={idNo} onChange={(e) => setIdNo(e.target.value)} /></label>
      </div>
      <div style={{ marginTop: 14 }}>
        <Sum label="Stay total" value={N(d.total)} />
        <Sum label="Paid so far" value={N(d.paid)} />
        <Sum label="Balance" value={N(d.balance)} cls="total" />
      </div>
      <div className="f2">
        {d.balance ? <label className="field"><span>Balance collected now (₦)</span><input id="camt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /></label> : null}
        <label className="field"><span>Caution deposit (₦)</span><input id="ccau" inputMode="numeric" value={cau} onChange={(e) => setCau(e.target.value)} /></label>
        <label className="field"><span>Paid by</span><MethodSelect id="cmeth" value={method} set={setMethod} /></label>
      </div>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onClose}>Cancel</button>
        <button className="btn go" id="docheckin" disabled={blocked || busy} onClick={submit}>Check in & hand over key</button>
      </div>
    </>
  );
}

/* ---------- check out ---------- */
const CHECKS = ["Keys returned", "Apartment inspected", "Nothing damaged or missing — or charged below"];

function CheckOut({ d, onClose }: { d: D; onClose: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const checkOut = useMutation(api.frontdesk.checkOut);
  const [ticks, setTicks] = useState(CHECKS.map(() => false));
  const [ext, setExt] = useState("");
  const [extWhat, setExtWhat] = useState("");
  const [method, setMethod] = useState<Method>("Transfer");
  const [collectTyped, setCollect] = useState<string | null>(null);
  const { error, busy, run } = useSubmit(onClose);

  const extra = num(ext);
  const owed = d.balance + extra;
  const fromCaution = Math.min(owed, d.cautionHeld);
  const toCollect = owed - fromCaution;
  const refund = d.cautionHeld - fromCaution;
  const collect = collectTyped ?? String(toCollect);
  const allTicked = ticks.every(Boolean);

  const submit = () => run(async () => {
    const r = await checkOut({ token, resId: d._id, extra, extraWhat: extWhat, collect: toCollect ? num(collect) : 0, method, inspected: allTicked });
    toast(`${r.guest} checked out.${r.cleaner ? ` Cleaning job sent to ${first(r.cleaner)}.` : ""}`,
      `${r.held ? `Caution refund ${N(r.refund)}. ` : ""}${r.apt} shows as being cleaned until it's marked ready.${r.cleaner ? "" : " Add a housekeeper in Staff & settings to send cleaning jobs."}`);
  });

  return (
    <>
      <h2>Check out {d.guest}</h2>
      <p className="small muted">{d.apt} · {d.ref}</p>
      <div style={{ marginTop: 10 }}>
        {CHECKS.map((c, i) => (
          <button key={c} className="check" role="checkbox" aria-checked={ticks[i]} data-cocheck onClick={() => setTicks(ticks.map((t, j) => (j === i ? !t : t)))}>
            <span className="box"><Icon k="check" /></span><span className="lbl">{c}</span>
          </button>
        ))}
      </div>
      <div className="f2">
        <label className="field"><span>Damage or extras (₦)</span><input id="oext" inputMode="numeric" placeholder="0" value={ext} onChange={(e) => { setExt(e.target.value); setCollect(null); }} /></label>
        <label className="field"><span>What for</span><input id="oextw" placeholder="e.g. broken glass, laundry" value={extWhat} onChange={(e) => setExtWhat(e.target.value)} /></label>
      </div>
      <div id="osum" style={{ marginTop: 14 }}>
        <Sum label="Stay total" value={N(d.total)} />
        {extra ? <Sum label="Damage / extras" value={N(extra)} /> : null}
        <Sum label="Paid" value={N(d.paid)} />
        <Sum label="Owed" value={N(owed)} cls="total" />
        {d.cautionHeld ? <>
          <Sum label="Caution deposit held" value={N(d.cautionHeld)} />
          {fromCaution ? <Sum label="Taken from caution" value={N(fromCaution)} /> : null}
          <Sum label="Refund to guest" value={N(refund)} cls="good" />
        </> : null}
      </div>
      {toCollect ? (
        <div className="f2">
          <label className="field"><span>Still to collect (₦)</span><input id="oamt" inputMode="numeric" value={collect} onChange={(e) => setCollect(e.target.value)} /></label>
          <label className="field"><span>Paid by</span><MethodSelect id="ometh" value={method} set={setMethod} /></label>
        </div>
      ) : null}
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <p className="note"><Icon k="info" /><span>Anything owed comes out of the caution deposit first. Checking out sends a cleaning job to the housekeeper with the fewest open jobs.</span></p>
      <div className="foot">
        <button className="btn plain" onClick={onClose}>Cancel</button>
        <button className="btn go" id="obtn" disabled={!allTicked || busy} onClick={submit}>Check out</button>
      </div>
    </>
  );
}

/* ---------- record payment ---------- */
function Pay({ d, onClose }: { d: D; onClose: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const pay = useMutation(api.frontdesk.pay);
  const [amt, setAmt] = useState(String(d.balance));
  const [method, setMethod] = useState<Method>("Transfer");
  const { error, busy, run } = useSubmit(onClose);
  const submit = () => run(async () => {
    const r = await pay({ token, resId: d._id, amount: num(amt), method });
    toast(`${N(r.amount)} recorded for ${r.guest}`, r.left ? `Balance ${N(r.left)}.` : "Fully paid.");
  });
  return (
    <>
      <h2>Record payment</h2>
      <p className="small muted">{d.guest} · {d.apt} · {d.ref}</p>
      <div style={{ marginTop: 10 }}>
        <Sum label="Total" value={N(d.total)} />
        <Sum label="Paid" value={N(d.paid)} />
        <Sum label="Balance" value={N(d.balance)} cls="total" />
      </div>
      <div className="f2">
        <label className="field"><span>Amount (₦)</span><input id="pamt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        <label className="field"><span>Method</span><MethodSelect id="pmeth" value={method} set={setMethod} /></label>
      </div>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onClose}>Cancel</button>
        <button className="btn go" id="dopay" disabled={busy} onClick={submit}>Record payment</button>
      </div>
    </>
  );
}

/* ---------- cancel ---------- */
function Cancel({ d, onClose }: { d: D; onClose: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const cancel = useMutation(api.frontdesk.cancel);
  const [amt, setAmt] = useState(String(d.refundDue));
  const { error, busy, run } = useSubmit(onClose);
  const submit = () => run(async () => {
    const r = await cancel({ token, resId: d._id, refund: num(amt) });
    toast(`${r.ref} cancelled. ${r.apt} is free again.`, r.refund ? `${N(r.refund)} refund recorded.` : "");
  });
  return (
    <>
      <h2>Cancel {d.ref}</h2>
      <p className="small muted">{d.guest} · {d.apt} · {fd(d.from)} – {fd(d.to)}</p>
      <div className="msg warn">
        {d.refundPct === 100 ? <>More than 72 hours before arrival: <b>full refund</b>.</> : d.refundPct === 50 ? <>Within 72 hours of arrival: <b>50% refund</b>.</> : <>Same-day cancellation: <b>no refund</b>.</>}{" "}
        <span className="tiny">(Draft policy until management approves it.)</span>
      </div>
      <div style={{ marginTop: 12 }}>
        <Sum label="Paid" value={N(d.paid)} />
        <Sum label="Refund by policy" value={N(d.refundDue)} cls="total" />
      </div>
      <label className="field"><span>Refund to give (₦) — the manager can change it</span><input id="xamt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onClose}>Keep booking</button>
        <button className="btn dark" id="docancel" disabled={busy} onClick={submit}>Cancel booking</button>
      </div>
    </>
  );
}
