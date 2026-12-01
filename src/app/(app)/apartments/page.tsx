"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { addDays, isWknd, lagosToday, nightsOf, overlaps } from "@convex/lib/stay";
import { NewReservation, type Prefill } from "@/components/NewReservation";
import { Icon, PageHead, Sheet, useToast } from "@/components/ui";
import { errText, fd, fdw, N, num } from "@/lib/format";
import { useSession } from "@/lib/session";

const DAYS = 14;
const STATUS_TXT = { occupied: "Occupied", ready: "Ready", cleaning: "Being cleaned", maintenance: "Maintenance" };
const STATUS_DOT = { occupied: "occ", ready: "ready", cleaning: "clean", maintenance: "maint" };

export default function Apartments() {
  const { token, me } = useSession();
  const toast = useToast();
  const today = lagosToday();
  const board = useQuery(api.apartments.board, { token, from: today, days: DAYS });
  const setState = useMutation(api.apartments.setState);
  const [pre, setPre] = useState<Prefill>(null);
  const [adding, setAdding] = useState(false);
  const canEdit = (me?.role === "manager" || me?.role === "director");

  const mark = async (aptId: Id<"apartments">, state: "ready" | "maintenance", name: string) => {
    try {
      await setState({ token, aptId, state });
      toast(state === "ready" ? `${name} is ready for guests` : `${name} marked for maintenance`);
    } catch (e) {
      toast(errText(e));
    }
  };

  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const endX = addDays(days[DAYS - 1], 1);

  return (
    <>
      <PageHead title="Apartments" sub={board?.length === 0 ? "Add your apartments to start taking bookings." : "Next 14 days. Tap any empty day to book it. Shaded days are weekend rates."}>
        {canEdit ? <button className="btn plain" onClick={() => setAdding(true)}><Icon k="plus" />Add apartment</button> : null}
        {canEdit && board?.length ? <button className="btn go" onClick={() => setPre({})}><Icon k="plus" />New reservation</button> : null}
      </PageHead>

      {board?.length === 0 ? (
        <section className="card empty-start">
          <h2>No apartments yet</h2>
          <p className="muted">{canEdit ? "Add each apartment with its weekday and weekend price. Then you can take bookings." : "The Operations Manager hasn't added any apartments yet."}</p>
          {canEdit ? <button className="btn go" onClick={() => setAdding(true)}><Icon k="plus" />Add your first apartment</button> : null}
        </section>
      ) : <>

      <section className="card">
        {!board ? <p className="loading">Loading…</p> : (
          <div className="calwrap"><div className="cal">
            <div className="calrow headrow">
              <div className="lab" />
              {days.map((d, i) => {
                const dt = new Date(d + "T12:00:00Z");
                return (
                  <div key={d} className={`day ${i === 0 ? "today" : ""} ${isWknd(d) ? "wk" : ""}`} style={{ gridColumn: i + 2 }}>
                    {dt.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}<b>{dt.getUTCDate()}</b>
                  </div>
                );
              })}
            </div>
            {board.map((a) => (
              <div className="calrow" key={a._id}>
                <div className="lab">{a.name}<small>{a.type} · {N(a.rate)}</small></div>
                {days.map((d, i) => {
                  const busy = a.state === "maintenance" || a.stays.some((r) => overlaps(r, { from: d, to: addDays(d, 1) }));
                  const free = !busy && canEdit;
                  return (
                    <button
                      key={d}
                      className={`day ${isWknd(d) ? "wk" : ""} ${free ? "free" : ""}`}
                      style={{ gridColumn: i + 2 }}
                      disabled={!free}
                      tabIndex={free ? undefined : -1}
                      aria-label={free ? `Book ${a.name} from ${fd(d)}` : undefined}
                      onClick={free ? () => setPre({ aptId: a._id, from: d }) : undefined}
                    />
                  );
                })}
                {a.stays.filter((r) => r.from < endX && r.to > today).map((r) => {
                  const s = Math.max(0, nightsOf(today, r.from)), e = Math.min(DAYS, nightsOf(today, r.to));
                  if (e <= s) return null;
                  return (
                    <div key={r._id} className={`bar ${r.status === "in" ? "in" : ""} ${r.from < today ? "cont-l" : ""} ${r.to > endX ? "cont-r" : ""}`} style={{ gridColumn: `${s + 2}/${e + 2}` }}>
                      {r.short}
                    </div>
                  );
                })}
              </div>
            ))}
          </div></div>
        )}
        <div className="legend"><span><i className="dot occ" />Booked</span><span><i className="dot ready" />Guest in house</span></div>
      </section>

      <section className="card scrollx" style={{ marginTop: 14 }}>
        <div className="head"><h2>Right now</h2></div>
        <table className="tbl stack">
          <thead><tr><th>Apartment</th><th>Status</th><th>Guest</th><th>Next arrival</th><th /></tr></thead>
          <tbody>
            {board?.map((a) => (
              <tr key={a._id}>
                <td><b>{a.name}</b><div className="muted small">{a.type} · {N(a.rate)} weekdays · {N(a.wknd)} weekends</div></td>
                <td><span className="small"><i className={`dot ${STATUS_DOT[a.status]}`} />{STATUS_TXT[a.status]}</span></td>
                <td data-l="Guest">{a.inHouse ? <>{a.inHouse.guest} <span className="muted small">until {fd(a.inHouse.to)}</span></> : <span className="muted">—</span>}</td>
                <td data-l="Next">{a.next ? <>{a.next.guest} <span className="muted small">{fdw(a.next.from)}</span></> : <span className="muted">None booked</span>}</td>
                <td>
                  {canEdit ? (
                    <div className="acts">
                      {a.status === "cleaning" ? <button className="btn plain sm" onClick={() => mark(a._id, "ready", a.name)}>Mark ready</button> : null}
                      {a.status === "ready" ? <button className="btn plain sm" onClick={() => mark(a._id, "maintenance", a.name)}>Maintenance</button> : null}
                      {a.status === "maintenance" ? <button className="btn plain sm" onClick={() => mark(a._id, "ready", a.name)}>Back in use</button> : null}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      </>}

      <NewReservation pre={pre} onClose={() => setPre(null)} />
      <Sheet open={adding} onClose={() => setAdding(false)}>
        {adding ? <AddApartment onDone={() => setAdding(false)} /> : null}
      </Sheet>
    </>
  );
}

function AddApartment({ onDone }: { onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const create = useMutation(api.apartments.create);
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [rate, setRate] = useState("");
  const [wknd, setWknd] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const n = await create({ token, name, type, rate: num(rate), wknd: num(wknd || rate) });
      onDone();
      toast(`${n} added`, "It's ready for bookings.");
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2>Add apartment</h2>
      <p className="small muted">Prices are per night. Friday and Saturday nights use the weekend price.</p>
      <label className="field"><span>Name or number</span><input id="aname" placeholder="e.g. Apartment 1" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Type</span><input id="atype" list="atypes" placeholder="e.g. Studio" value={type} onChange={(e) => setType(e.target.value)} />
        <datalist id="atypes">{["Studio", "1 bedroom", "2 bedroom", "3 bedroom", "Penthouse"].map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      <div className="f2">
        <label className="field"><span>Weekday price (₦)</span><input id="arate" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label className="field"><span>Fri & Sat price (₦)</span><input id="awknd" inputMode="numeric" placeholder="Same as weekday" value={wknd} onChange={(e) => setWknd(e.target.value)} /></label>
      </div>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onDone}>Cancel</button>
        <button className="btn go" id="asave" disabled={busy} onClick={submit}>{busy ? "Adding…" : "Add apartment"}</button>
      </div>
    </>
  );
}
