"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ExpenseRow } from "@/components/ExpenseRow";
import { Card, Count, PageHead } from "@/components/ui";
import { N } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function Approvals() {
  const { token } = useSession();
  const x = useQuery(api.expenses.list, { token });
  const pend = x?.rows.filter((e) => e.status === "pending") ?? [];
  const done = x?.rows.filter((e) => e.status !== "pending").slice(0, 10) ?? [];
  return (
    <>
      <PageHead title="Approvals" sub={x ? `Expenses over ${N(x.limit)} wait for you before they count.` : " "} />
      <div className="grid two">
        <Card title="Waiting for you" right={<Count>{pend.length}</Count>}>{pend.length ? pend.map((e) => <ExpenseRow key={e._id} e={e} canApprove />) : <p className="empty">Nothing waiting. You&apos;re all caught up.</p>}</Card>
        <Card title="Recent expenses">{done.length ? done.map((e) => <ExpenseRow key={e._id} e={e} canApprove={false} />) : <p className="empty">No expenses yet.</p>}</Card>
      </div>
    </>
  );
}
