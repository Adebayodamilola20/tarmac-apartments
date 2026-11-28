"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { NewReservation, type Prefill } from "@/components/NewReservation";
import { PageHead, Pill, Sheet } from "@/components/ui";
import { fd, N } from "@/lib/format";
import { useSession } from "@/lib/session";

const STATUS: Record<string, [cls: "ok" | "idle" | "dark", text: string]> = { booked: ["dark", "Booked"], in: ["ok", "In house"], out: ["idle", "Checked out"], cancelled: ["idle", "Cancelled"] };

export default function Guests() {
  const { token } = useSession();
  const [q, setQ] = useState("");
  const data = useQuery(api.guests.list, { token, q });
  const [open, setOpen] = useState<Id<"guests"> | null>(null);
  const [pre, setPre] = useState<Prefill>(null);

  return (
    <>
      <PageHead title="Guests" sub={data ? `${data.total} guest${data.total === 1 ? "" : "s"} on record` : " "} />
      <input className="search" type="search" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guests" />
      <section className="card scrollx" style={{ marginTop: 14 }}>
        {!data ? <p className="loading">Loading…</p> : data.rows.length ? (
          <table className="tbl stack">
            <thead><tr><th>Guest</th><th>Phone</th><th className="r">Stays</th><th className="r">Total paid</th><th>Last stay</th></tr></thead>
            <tbody>
              {data.rows.map((g) => (
                <tr key={g._id} style={{ cursor: "pointer" }} tabIndex={0} onClick={() => setOpen(g._id)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(g._id); }}>
                  <td><b>{g.name}</b>{g.stays > 1 ? <> <Pill cls="ok">Returning</Pill></> : null}</td>
                  <td>{g.phone || "—"}</td>
                  <td className="r" data-l="Stays">{g.stays}</td>
                  <td className="r" data-l="Paid">{N(g.spent)}</td>
                  <td data-l="Last stay">{g.last ? fd(g.last) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">{q ? `No guest matches “${q}”.` : "No guests yet. They're added when you make a booking."}</p>}
      </section>
      <Sheet open={open !== null} onClose={() => setOpen(null)}>
        {open ? <GuestCard id={open} onBook={(name, phone) => { setOpen(null); setPre({ name, phone }); }} /> : null}
      </Sheet>
      <NewReservation pre={pre} onClose={() => setPre(null)} />
    </>
  );
}

function GuestCard({ id, onBook }: { id: Id<"guests">; onBook: (name: string, phone: string) => void }) {
  const { token } = useSession();
  const g = useQuery(api.guests.detail, { token, guestId: id });
  if (!g) return <p className="loading">Loading…</p>;
  return (
    <>
      <h2>{g.name}</h2>
      <p className="small muted">{g.phone}{g.idNo ? ` · ${g.idType} ${g.idNo}` : ""}</p>
      <div style={{ marginTop: 12 }}>
        {g.stays.map((r) => (
          <div className="row" key={r._id}>
            <div className="main"><div className="t">{r.apt} · {fd(r.from)} – {fd(r.to)}</div><div className="s">{r.ref} · {r.source} · paid {N(r.paid)}{r.balance ? ` · owes ${N(r.balance)}` : ""}</div></div>
            <Pill cls={STATUS[r.status][0]}>{STATUS[r.status][1]}</Pill>
          </div>
        ))}
      </div>
      <div className="foot"><button className="btn go" onClick={() => onBook(g.name, g.phone)}>Book again</button></div>
    </>
  );
}
