"use client";

import { useQuery } from "convex/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@convex/_generated/api";
import { dayOf, fd, N, tm } from "@/lib/format";
import { useSession } from "@/lib/session";

// A printable receipt for one booking: every payment, the balance and the caution deposit.
export default function Receipt() {
  const { ref } = useParams<{ ref: string }>();
  const { token, me } = useSession();
  const router = useRouter();
  const r = useQuery(api.frontdesk.receipt, token ? { token, ref } : "skip");
  useEffect(() => { if (me === null) router.replace("/login"); }, [me, router]);
  if (r === undefined) return <p className="loading">Loading…</p>;
  if (r === null) return <p className="loading">No booking {ref}.</p>;
  return (
    <div className="receipt">
      <div className="receipt-bar no-print">
        <button className="btn plain sm" onClick={() => router.back()}>Back</button>
        <button className="btn go sm" onClick={() => print()}>Print or save as PDF</button>
      </div>
      <article className="receipt-card">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crest.png" alt="" />
          <div><b>Tarmac Luxury Apartments</b><span>Receipt · {r.ref}</span></div>
        </header>
        <div className="receipt-meta">
          <div><span>Guest</span><b>{r.guest}</b>{r.phone ? <small>{r.phone}</small> : null}</div>
          <div><span>Stay</span><b>{r.apt}</b><small>{fd(r.from)} – {fd(r.to)} · {r.nights} night{r.nights > 1 ? "s" : ""}</small></div>
        </div>
        <table className="tbl">
          <tbody>
            <tr><td>{r.apt} ({r.aptType}), {r.nights} night{r.nights > 1 ? "s" : ""}</td><td className="r">{N(r.price)}</td></tr>
            {r.extra ? <tr><td>Damage / extras{r.extraWhat ? `: ${r.extraWhat}` : ""}</td><td className="r">{N(r.extra)}</td></tr> : null}
            <tr><td><b>Total</b></td><td className="r"><b>{N(r.total)}</b></td></tr>
          </tbody>
        </table>
        <h3>Payments</h3>
        <table className="tbl">
          <tbody>
            {r.payments.length ? r.payments.map((p) => (
              <tr key={p._id}><td>{fd(dayOf(p.at))}, {tm(p.at)} · {p.method}</td><td className="r">{N(p.amount)}</td></tr>
            )) : <tr><td className="muted">No payments yet</td><td /></tr>}
            <tr><td><b>Paid</b></td><td className="r"><b>{N(r.paid)}</b></td></tr>
            <tr><td><b>Balance</b></td><td className="r"><b>{N(r.balance)}</b></td></tr>
          </tbody>
        </table>
        {r.caution ? <p className="small muted" style={{ marginTop: 14 }}>Caution deposit {N(r.caution)}{r.cautionState === "refunded" ? `, ${N(r.cautionRefund)} refunded at check-out.` : ", held until check-out."}</p> : null}
        <footer className="small muted">Thank you for staying with us.</footer>
      </article>
    </div>
  );
}
