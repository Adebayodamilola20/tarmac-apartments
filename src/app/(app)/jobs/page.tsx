"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Card, Count, Icon, PageHead, Pill, Sheet, useToast } from "@/components/ui";
import { errText, first, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

// Housekeeper: job list and checklist side by side on wide screens, one at a time on a phone.
export default function Jobs() {
  const { token, me } = useSession();
  const toast = useToast();
  const jobs = useQuery(api.housekeeping.mine, { token });
  // Show the tick straight away; the server confirms it in the background.
  const tick = useMutation(api.housekeeping.tick).withOptimisticUpdate((store, { token: tk, taskId, i }) => {
    const cur = store.getQuery(api.housekeeping.mine, { token: tk });
    if (!cur) return;
    store.setQuery(api.housekeeping.mine, { token: tk }, cur.map((j) => j._id !== taskId ? j : { ...j, status: "doing" as const, items: j.items.map((x, k) => (k === i ? { ...x, done: !x.done } : x)) }));
  });
  const finish = useMutation(api.housekeeping.finish);
  const [picked, setPicked] = useState<Id<"tasks"> | null>(null);
  const [problemFor, setProblemFor] = useState<{ aptId: Id<"apartments">; apt: string } | null>(null);
  if (!me) return null;
  const open = jobs?.filter((j) => j.status !== "done").length ?? 0;
  const chosen = picked ? jobs?.find((j) => j._id === picked) : undefined;
  const t = chosen ?? jobs?.find((j) => j.status !== "done") ?? jobs?.[0];
  const n = t ? t.items.filter((i) => i.done).length : 0;

  const run = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { toast(errText(e)); } };

  return (
    <>
      <PageHead title={`Hi ${first(me.name)}`} sub={jobs ? (open ? `${open} job${open > 1 ? "s" : ""} to do today` : "All done for now") : " "} />
      <div className={`md ${chosen ? "open" : ""}`}>
        <div className="md-list">
          <Card title="My jobs" right={<Count>{open} to do</Count>}>
            {!jobs ? <p className="loading">Loading…</p> : jobs.length ? jobs.map((x) => {
              const d = x.items.filter((i) => i.done).length;
              return (
                <button key={x._id} className="tap row" aria-current={t?._id === x._id} onClick={() => setPicked(x._id)}>
                  <div className={`av ${x.kind === "Checkout clean" ? "dark" : ""}`}>{x.apt.replace(/[^A-Z0-9]/g, "").slice(0, 2) || x.apt.slice(0, 2)}</div>
                  <div className="main"><div className="t">{x.apt}</div><div className="s">{x.kind} · {d} of {x.items.length} done</div></div>
                  {x.status === "done" ? <Pill cls="ok">Done</Pill> : x.status === "doing" ? <Pill cls="late">Started</Pill> : <Pill cls="idle">To do</Pill>}
                </button>
              );
            }) : <p className="empty">No jobs yet.</p>}
          </Card>
          <p className="note"><Icon k="info" /><span>When a guest checks out, a cleaning job appears here on its own.</span></p>
        </div>
        <div className="md-detail">
          {t ? (
            <section className="card">
              <button className="back" onClick={() => setPicked(null)}><Icon k="back" />My jobs</button>
              <div className="head"><div><h2 style={{ fontSize: 22 }}>{t.apt}</h2><p className="small muted">{t.kind} · {n} of {t.items.length} done</p></div>{t.status === "done" ? <Pill cls="ok">Done</Pill> : null}</div>
              {t.items.map((it, i) => (
                <button key={i} className="check" role="checkbox" aria-checked={it.done} disabled={t.status === "done"} onClick={() => { setPicked(t._id); run(() => tick({ token, taskId: t._id, i })); }}>
                  <span className="box"><Icon k="check" /></span><span className="lbl">{it.t}</span>
                </button>
              ))}
              <div style={{ marginTop: 14 }}>
                {t.status === "done" ? <div className="msg ok"><b>Finished at {t.doneAt ? tm(t.doneAt) : ""}.</b> The manager can see it.</div>
                  : n === t.items.length ? <button className="btn go wide" id="finish" onClick={() => run(async () => { const r = await finish({ token, taskId: t._id }); toast(r.ready ? `${r.apt} is ready for guests` : `${r.apt} done`); })}><Icon k="check" />{t.kind === "Checkout clean" ? "Apartment is ready for guests" : "Job done"}</button>
                  : <button className="btn plain wide" disabled>Tick every item to finish</button>}
              </div>
              <div className="actions" style={{ marginTop: 10 }}><button className="btn plain" onClick={() => setProblemFor({ aptId: t.aptId, apt: t.apt })}>Report a problem</button></div>
            </section>
          ) : <section className="card"><p className="empty">No jobs yet.</p></section>}
        </div>
      </div>
      <Sheet open={problemFor !== null} onClose={() => setProblemFor(null)}>
        {problemFor ? <Problem {...problemFor} onDone={() => setProblemFor(null)} /> : null}
      </Sheet>
    </>
  );
}

function Problem({ aptId, apt, onDone }: { aptId: Id<"apartments">; apt: string; onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const report = useMutation(api.housekeeping.problem);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <>
      <h2>Report a problem</h2>
      <p className="small muted">{apt} · the manager and the Director will see it.</p>
      <label className="field"><span>What&apos;s wrong</span><textarea id="ptext" placeholder="e.g. shower is leaking" value={text} onChange={(e) => setText(e.target.value)} /></label>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onDone}>Cancel</button>
        <button className="btn go" id="psave" onClick={async () => { try { await report({ token, aptId, text }); onDone(); toast("Problem reported", "The manager and the Director can see it."); } catch (e) { setError(errText(e)); } }}>Send</button>
      </div>
    </>
  );
}
