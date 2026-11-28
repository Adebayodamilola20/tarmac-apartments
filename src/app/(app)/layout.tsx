"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@convex/_generated/api";
import { Icon } from "@/components/ui";
import { initials } from "@/lib/format";
import { NAVS, ROLE_SUB } from "@/lib/nav";
import { HOME, useSession } from "@/lib/session";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, token, setToken } = useSession();
  const signOut = useMutation(api.auth.signOut);
  const path = usePathname();
  const router = useRouter();

  const allowed = me ? NAVS[me.role].some(([h]) => h === path) : false;
  useEffect(() => {
    if (me === null) { setToken(""); router.replace("/login"); }
    else if (me && !allowed) router.replace(HOME[me.role]);
  }, [me, allowed, router, setToken]);

  if (!me || !allowed) return <p className="loading">Loading…</p>;

  const out = async () => {
    try { await signOut({ token }); } catch {}
    setToken("");
    router.replace("/login");
  };
  const nav = NAVS[me.role];

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="crest" src="/crest.png" alt="" />
          <div className="word">Tarmac Luxury Apartments<small>{ROLE_SUB[me.role]}</small></div>
          <button className="mob-out" onClick={out}>Sign out</button>
        </div>
        <nav className={`nav ${nav.length === 1 ? "one" : ""}`}>
          {nav.map(([href, label, icon]) => (
            <Link key={href} href={href} className="nl" aria-current={path === href ? "page" : undefined}>
              <Icon k={icon} />{label}
            </Link>
          ))}
        </nav>
        <div className="who">
          <div className="av">{initials(me.name)}</div>
          <div>{me.name}<small>{me.title}</small></div>
          <button className="out" onClick={out}>Sign out</button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
