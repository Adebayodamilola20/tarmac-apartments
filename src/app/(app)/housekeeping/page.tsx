"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Card, Count, Icon, PageHead, Pill, Sheet, useToast } from "@/components/ui";
import { errText, first, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function Housekeeping() {
  const { token } = useSession();
  const toast = useToast();
  const b = useQuery(api.housekeeping.board, { token });
  const assign = useMutation(api.housekeeping.assign);
  const [adding, setAdding] = useState(false);
  const give = async (taskId: Id<"tasks">, staffId: Id<"staff">, name: string) => {
    try { await assign({ token, taskId, staffId }); toast(`Job given to ${first(name)}`); } catch (e) { toast(errText(e)); }
  };
  type Row = NonNullable<typeof b>["unassigned"][number];
  const row = (t: Row, extra: React.ReactNode) => {
    const n = t.items.filter((i) => i.done).length;
    return (
      <div className="row" key={t._id}>
        <div className="main"><div className="t">{t.apt} · {t.kind}</div><div className="s">{n} of {t.items.length} done{t.doneAt ? ` · finished ${tm(t.doneAt)}` : ""}</div><div className="prog"><i style={{ width: `${(n / t.items.length) * 100}%` }} /></div></div>
        {extra}
      </div>
    );
  };
  return (
    <>
      <PageHead title="Housekeeping" sub="Check-outs create a cleaning job automatically.">
        {b?.housekeepers.length ? <button className="btn go" onClick={() => setAdding(true)}><Icon k="plus" />New job</button> : null}
      </PageHead>
      {!b ? <p className="loading">Loading…</p> : <>
        {!b.housekeepers.length ? <section className="card empty-start"><h2>No housekeepers yet</h2><p className="muted">Add housekeepers in Staff &amp; settings. Cleaning jobs are then shared out to them automatically.</p></section> : null}
        {b.unassigned.length ? (
          <Card title="Waiting for a housekeeper" right={<Count>{b.unassigned.length}</Count>} style={{ marginBottom: 14 }}>
            {b.unassigned.map((t) => row(t, <div className="end">{b.housekeepers.map((h) => <button key={h._id} className="btn plain sm" onClick={() => give(t._id, h._id, h.name)}>Give to {first(h.name)}</button>)}</div>))}
          </Card>
        ) : null}
        <div className="grid two" style={{ marginTop: 0 }}>
          {b.housekeepers.map((h) => {
            const other = b.housekeepers.find((o) => o._id !== h._id);
            const open = h.tasks.filter((t) => t.status !== "done").length;
            return (
              <Card key={h._id} title={h.name} right={<Count>{open} open</Count>}>
                {h.tasks.length ? h.tasks.map((t) => row(t, t.status === "done" ? <Pill cls="ok">Done</Pill> : other ? <button className="btn plain sm" onClick={() => give(t._id, other._id, other.name)}>Give to {first(other.name)}</button> : t.status === "doing" ? <Pill cls="late">In progress</Pill> : <Pill cls="idle">Waiting</Pill>)) : <p className="empty">No jobs.</p>}
              </Card>
            );
          })}
        </div>
      </>}
      <Sheet open={adding} onClose={() => setAdding(false)}>
        {adding && b ? <NewJob b={b} onDone={() => setAdding(false)} /> : null}
      </Sheet>
    </>
  );
}

const STATE = { ready: "Ready", cleaning: "Being cleaned", maintenance: "Maintenance" };

function NewJob({ b, onDone }: { b: { housekeepers: { _id: Id<"staff">; name: string; tasks: { status: string }[] }[]; apartments: { _id: Id<"apartments">; name: string; state: "ready" | "cleaning" | "maintenance" }[] }; onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const create = useMutation(api.housekeeping.create);
  const [apt, setApt] = useState(b.apartments[0]?._id ?? "");
  const [kind, setKind] = useState<"Daily clean" | "Checkout clean">("Daily clean");
  const [who, setWho] = useState(b.housekeepers[0]?._id ?? "");
  const [error, setError] = useState("");
  return (
    <>
      <h2>New housekeeping job</h2>
      <label className="field"><span>Apartment</span><select id="tapt" value={apt} onChange={(e) => setApt(e.target.value as Id<"apartments">)}>{b.apartments.map((a) => <option key={a._id} value={a._id}>{a.name} · {STATE[a.state]}</option>)}</select></label>
      <label className="field"><span>Job</span><select id="tkind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option>Daily clean</option><option>Checkout clean</option></select></label>
      <label className="field"><span>Give to</span><select id="twho" value={who} onChange={(e) => setWho(e.target.value as Id<"staff">)}>{b.housekeepers.map((h) => <option key={h._id} value={h._id}>{h.name} · {h.tasks.filter((t) => t.status !== "done").length} open</option>)}</select></label>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onDone}>Cancel</button>
        <button className="btn go" id="tsave" onClick={async () => { try { const r = await create({ token, aptId: apt as Id<"apartments">, kind, staffId: who as Id<"staff"> }); onDone(); toast(`Job sent to ${first(r.who)}`, `${kind} in ${r.apt}.`); } catch (e) { setError(errText(e)); } }}>Send job</button>
      </div>
    </>
  );
}
