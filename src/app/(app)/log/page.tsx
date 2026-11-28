"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { LogRow } from "@/components/LogRow";
import { PageHead } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function FullLog() {
  const { token } = useSession();
  const g = useQuery(api.security.gate, { token });
  return (
    <>
      <PageHead title="Full log" sub={g ? `${g.log.length} entr${g.log.length === 1 ? "y" : "ies"} today` : " "} />
      <section className="card">{!g ? <p className="loading">Loading…</p> : g.log.length ? g.log.map((l) => <LogRow key={l._id} l={l} />) : <p className="empty">Nothing logged yet.</p>}</section>
    </>
  );
}
