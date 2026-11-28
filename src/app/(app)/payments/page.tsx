"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { Desk, type DeskAction } from "@/components/Desk";
import { Card, Count, Icon, PageHead } from "@/components/ui";
import { dayOf, fd, N, tm } from "@/lib/format";
import { useSession } from "@/lib/session";
import { TEST_PHONE } from "@convex/lib/stay";

export default function Payments() {
  const { token } = useSession();
  const p = useQuery(api.payments.page, { token });
  const [desk, setDesk] = useState<DeskAction>(null);
  return (
    <>
      <PageHead title="Payments" sub={p ? `${N(p.month)} received this month` : " "} />
      {!p ? <p className="loading">Loading…</p> : (
        <div className="grid two" style={{ marginTop: 0 }}>
          <Card title="Owed" right={<Count>{N(p.owed.reduce((s, r) => s + r.balance, 0))}</Count>}>
            {p.owed.length ? p.owed.map((r) => (
              <div className="row" key={r._id}>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · paid {N(r.paid)} of {N(r.total)}</div></div>
                <div className="end"><b>{N(r.balance)}</b><button className="btn dark sm" onClick={() => setDesk({ kind: "pay", resId: r._id })}>Record</button></div>
              </div>
            )) : <p className="empty">Nobody owes anything.</p>}
          </Card>
          <Card title="Latest payments">
            {p.recent.length ? p.recent.map((x) => (
              <div className="row" key={x._id}>
                <div className="main"><div className="t">{x.guest}</div><div className="s">{x.method} · {fd(dayOf(x.at))}, {tm(x.at)} · <Link className="ref" href={`/receipt/${x.ref}`}>{x.ref}</Link></div></div>
                <b className={x.amount < 0 ? "owe" : ""}>{N(x.amount)}</b>
              </div>
            )) : <p className="empty">No payments yet.</p>}
          </Card>
          <Card title="Caution deposits held" right={<Count>{N(p.held.reduce((s, r) => s + r.amount, 0))}</Count>}>
            {p.held.length ? p.held.map((r) => (
              <div className="row" key={r._id}>
                <div className="main"><div className="t">{r.guest}</div><div className="s">{r.apt} · refunded at check-out after inspection</div></div>
                <b>{N(r.amount)}</b>
              </div>
            )) : <p className="empty">No caution deposits held.</p>}
          </Card>
        </div>
      )}
      <p className="note"><Icon k="info" /><span>The app only records payments. Money goes straight to Tarmac&apos;s bank. Every payment queues a receipt message for the guest; while testing, all messages go to {TEST_PHONE}.</span></p>
      <Desk action={desk} onClose={() => setDesk(null)} />
    </>
  );
}
