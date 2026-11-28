"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { Card, Count, PageHead } from "@/components/ui";
import { fd, N } from "@/lib/format";
import { useSession } from "@/lib/session";

const TABS = [["today", "Today"], ["week", "This week"], ["month", "This month"]] as const;
const LABEL = { today: "Today", week: "Last 7 days", month: "This month" };

const Row = ({ t, v }: { t: string; v: string | number }) => <div className="row"><div className="main"><div className="t">{t}</div></div><b>{v}</b></div>;

export default function Reports() {
  const { token } = useSession();
  const [period, setPeriod] = useState<"today" | "week" | "month">("week");
  const r = useQuery(api.director.reports, { token, period });
  return (
    <>
      <PageHead title="Reports" sub={r ? `${LABEL[period]} · ${fd(r.from)}${r.from !== r.to ? ` – ${fd(r.to)}` : ""}` : " "}>
        <div className="tabs" role="group">{TABS.map(([k, t]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{t}</button>)}</div>
      </PageHead>
      {!r ? <p className="loading">Loading…</p> : <>
        <div className="kpis k6">
          <div><span>Money in</span><b>{N(r.moneyIn)}</b></div>
          <div><span>Expenses</span><b>{N(r.spent)}</b></div>
          <div><span>Left over</span><b style={{ color: "var(--green-ink)" }}>{N(r.left)}</b></div>
          <div><span>Occupancy</span><b>{r.occupancy}%</b></div>
          <div><span>Average nightly rate</span><b>{N(r.adr)}</b></div>
          <div><span>Revenue per apartment-night</span><b>{N(r.revpar)}</b></div>
        </div>
        <div className="grid">
          <Card title="Bookings" right={<Count>{r.newBookings} new</Count>}>
            {r.sources.length ? r.sources.map((s) => <Row key={s.source} t={s.source} v={s.n} />) : <p className="empty">No new bookings in this period.</p>}
            <Row t="Cancellation rate" v={`${r.cancelRate}%`} />
          </Card>
          <Card title="By apartment">
            {r.byApartment.length ? (
              <table className="tbl"><thead><tr><th>Apartment</th><th className="r">Nights</th><th className="r">Room revenue</th></tr></thead>
                <tbody>{r.byApartment.map((a) => <tr key={a.name}><td>{a.name}</td><td className="r">{a.nights}</td><td className="r">{N(a.rev)}</td></tr>)}</tbody></table>
            ) : <p className="empty">No apartments yet.</p>}
          </Card>
          <Card title="Expenses by category" right={<Count>{N(r.spent)}</Count>}>
            {r.byCategory.length ? r.byCategory.map((c) => <Row key={c.cat} t={c.cat} v={N(c.amount)} />) : <p className="empty">No approved expenses in this period.</p>}
          </Card>
          <Card title="Operations">
            <Row t="Cleaning jobs finished" v={r.ops.cleaned} />
            <Row t="Security incidents" v={r.ops.incidents} />
            <Row t="Maintenance problems reported" v={r.ops.problems} />
            <Row t="Caution deposits held now" v={N(r.ops.held)} />
            <Row t="Owed by guests now" v={N(r.ops.owed)} />
          </Card>
        </div>
      </>}
    </>
  );
}
