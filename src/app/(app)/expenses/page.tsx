"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { lagosToday } from "@convex/lib/stay";
import { ExpenseRow } from "@/components/ExpenseRow";
import { Icon, PageHead, Sheet, useToast } from "@/components/ui";
import { errText, N, num } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function Expenses() {
  const { token } = useSession();
  const x = useQuery(api.expenses.list, { token });
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title="Expenses" sub={x ? `${N(x.monthTotal)} approved this month · over ${N(x.limit)} needs the Director's approval` : " "}>
        <button className="btn go" onClick={() => setAdding(true)}><Icon k="plus" />Add expense</button>
      </PageHead>
      <section className="card">{!x ? <p className="loading">Loading…</p> : x.rows.length ? x.rows.map((e) => <ExpenseRow key={e._id} e={e} canApprove={false} />) : <p className="empty">No expenses yet.</p>}</section>
      <Sheet open={adding} onClose={() => setAdding(false)}>
        {adding && x ? <AddExpense cats={x.categories} limit={x.limit} onDone={() => setAdding(false)} /> : null}
      </Sheet>
    </>
  );
}

function AddExpense({ cats, limit, onDone }: { cats: string[]; limit: number; onDone: () => void }) {
  const { token } = useSession();
  const toast = useToast();
  const add = useMutation(api.expenses.add);
  const [cat, setCat] = useState(cats[0]);
  const [what, setWhat] = useState("");
  const [amt, setAmt] = useState("");
  const [day, setDay] = useState(lagosToday());
  const [error, setError] = useState("");
  return (
    <>
      <h2>Add expense</h2>
      <p className="small muted">Anything over {N(limit)} waits for the Director&apos;s approval.</p>
      <label className="field"><span>Category</span><select id="ecat" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="field"><span>What for</span><input id="ewhat" placeholder="e.g. Generator diesel, 400 litres" value={what} onChange={(e) => setWhat(e.target.value)} /></label>
      <div className="f2">
        <label className="field"><span>Amount (₦)</span><input id="eamt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        <label className="field"><span>Date</span><input id="eday" type="date" max={lagosToday()} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      </div>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
      <div className="foot">
        <button className="btn plain" onClick={onDone}>Cancel</button>
        <button className="btn go" id="esave" onClick={async () => { try { const r = await add({ token, cat, what, amount: num(amt), day }); onDone(); toast(r.status === "pending" ? "Sent to the Director for approval" : "Expense added", `${what} · ${N(num(amt))}`); } catch (e) { setError(errText(e)); } }}>Add expense</button>
      </div>
    </>
  );
}
