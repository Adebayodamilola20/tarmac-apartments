"use client";

import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Pill, useToast } from "@/components/ui";
import { errText, fd, first, N } from "@/lib/format";
import { useSession } from "@/lib/session";

export type Expense = { _id: Id<"expenses">; cat: string; what: string; amount: number; day: string; status?: string; by: string };

export function ExpenseRow({ e, canApprove }: { e: Expense; canApprove: boolean }) {
  const { token } = useSession();
  const toast = useToast();
  const decide = useMutation(api.expenses.decide);
  const status = e.status ?? "pending";
  const act = async (approve: boolean) => {
    try { const r = await decide({ token, expenseId: e._id, approve }); toast(`${approve ? "Approved" : "Rejected"}: ${r.what}`, N(r.amount)); } catch (x) { toast(errText(x)); }
  };
  return (
    <div className="row">
      <div className="main"><div className="t">{e.what}</div><div className="s">{e.cat} · {fd(e.day)} · added by {first(e.by)}</div></div>
      <b>{N(e.amount)}</b>
      {canApprove && status === "pending" ? (
        <div className="end"><button className="btn go sm" onClick={() => act(true)}>Approve</button><button className="btn plain sm" onClick={() => act(false)}>Reject</button></div>
      ) : status === "pending" ? <Pill cls="late">Waiting for Director</Pill> : status === "rejected" ? <Pill cls="bad">Rejected</Pill> : <Pill cls="ok">Approved</Pill>}
    </div>
  );
}
