"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { addDays, lagosToday, SOURCES, type Source } from "@convex/lib/stay";
import { Sheet, useToast } from "@/components/ui";
import { errText, fd, N, num } from "@/lib/format";
import { useSession } from "@/lib/session";

export type Prefill = { aptId?: Id<"apartments">; from?: string; name?: string; phone?: string } | null;

export function NewReservation({ pre, onClose }: { pre: Prefill; onClose: () => void }) {
  return (
    <Sheet open={pre !== null} onClose={onClose}>
      {pre !== null ? <Form pre={pre} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Form({ pre, onClose }: { pre: NonNullable<Prefill>; onClose: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const today = lagosToday();
  const apts = useQuery(api.apartments.list, { token });
  const guests = useQuery(api.reservations.guestSuggestions, { token });
  const create = useMutation(api.reservations.create);

  const [name, setName] = useState(pre.name ?? "");
  const [phone, setPhone] = useState(pre.phone ?? "");
  const [picked, setAptId] = useState<Id<"apartments"> | "">(pre.aptId ?? "");
  const aptId = picked || apts?.[0]?._id || ""; // first apartment until one is picked
  const [from, setFrom] = useState(pre.from ?? today);
  const [to, setTo] = useState(addDays(pre.from ?? today, 2));
  const [src, setSrc] = useState<Source>("WhatsApp");
  const [dep, setDep] = useState("");
  const [method, setMethod] = useState<"Transfer" | "POS" | "Cash">("Transfer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const check = useQuery(api.reservations.check, aptId ? { token, aptId, from, to, today } : "skip");

  const onName = (v: string) => {
    setName(v);
    const g = guests?.find((x) => x.name.toLowerCase() === v.trim().toLowerCase());
    if (g && !phone) setPhone(g.phone);
  };

  async function save() {
    setError("");
    if (!name.trim()) return setError("Enter the guest's name.");
    if (!aptId || check?.kind !== "free") return;
    setBusy(true);
    try {
      const r = await create({ token, guestName: name, phone, aptId, from, to, source: src, deposit: num(dep), depositMethod: method });
      onClose();
      toast(`Booked ${r.apt} for ${name.trim()} · ${r.ref}`, "Confirmation message saved to the outbox (test mode).");
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  if (apts && apts.length === 0) return (
    <>
      <h2>New reservation</h2>
      <div className="msg warn">Add an apartment first, on the Apartments page.</div>
      <div className="foot"><button className="btn plain" onClick={onClose}>Close</button></div>
    </>
  );

  return (
    <>
      <h2>New reservation</h2>
      <p className="small muted">The system checks the apartment is free before it saves.</p>
      <label className="field"><span>Guest name</span>
        <input id="rname" list="glist" placeholder="Start typing a name" autoComplete="off" value={name} onChange={(e) => onName(e.target.value)} />
        <datalist id="glist">{guests?.map((g, i) => <option key={i} value={g.name} />)}</datalist>
      </label>
      <label className="field"><span>Phone (WhatsApp)</span>
        <input id="rphone" type="tel" placeholder="0803 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="field"><span>Apartment</span>
        <select id="rapt" value={aptId} onChange={(e) => setAptId(e.target.value as Id<"apartments">)}>
          {apts?.map((a) => <option key={a._id} value={a._id}>{a.name} · {a.type}</option>)}
        </select>
      </label>
      <div className="f2">
        <label className="field"><span>Check in</span><input id="rfrom" type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>Check out</span><input id="rto" type="date" value={to} min={from ? addDays(from, 1) : today} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="f2">
        <label className="field"><span>Booked through</span>
          <select id="rsrc" value={src} onChange={(e) => setSrc(e.target.value as Source)}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="field"><span>Deposit paid now (₦)</span><input id="rdep" inputMode="numeric" placeholder="0" value={dep} onChange={(e) => setDep(e.target.value)} /></label>
        {num(dep) > 0 ? (
          <label className="field"><span>Deposit paid by</span>
            <select id="rmeth" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}><option>Transfer</option><option>POS</option><option>Cash</option></select>
          </label>
        ) : null}
      </div>

      <div id="rcheck">
        {!check ? null : check.kind === "bad" ? (
          <div className="msg bad">{check.text}</div>
        ) : check.kind === "clash" ? (
          <div className="msg bad">
            <b>{check.apt} is already booked</b> by {check.guest}, {fd(check.from)} – {fd(check.to)} ({check.ref}). It can&apos;t be booked twice.
            {check.alts.length ? (
              <>
                <div style={{ marginTop: 8 }}>Free for these dates:</div>
                <div className="alts">{check.alts.map((x) => <button key={x._id} onClick={() => setAptId(x._id)}>{x.name}</button>)}</div>
              </>
            ) : <div style={{ marginTop: 6 }}>Every apartment is taken for these dates.</div>}
          </div>
        ) : (
          <div className="msg ok">
            <b>{check.apt} is free.</b>
            {check.weekday ? <div className="sum"><span>{N(check.rate)} × {check.weekday} weekday night{check.weekday > 1 ? "s" : ""}</span><span>{N(check.weekday * check.rate)}</span></div> : null}
            {check.weekend ? <div className="sum"><span>{N(check.wknd)} × {check.weekend} weekend night{check.weekend > 1 ? "s" : ""}</span><span>{N(check.weekend * check.wknd)}</span></div> : null}
            <div className="sum total"><span>Total</span><span>{N(check.total)}</span></div>
          </div>
        )}
        {error ? <div className="msg bad" role="alert">{error}</div> : null}
      </div>

      <div className="foot">
        <button className="btn plain" onClick={onClose}>Cancel</button>
        <button className="btn go" id="rsave" disabled={busy || check?.kind !== "free"} onClick={save}>{busy ? "Saving…" : "Save booking"}</button>
      </div>
    </>
  );
}
