"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@convex/_generated/api";
import { Icon } from "@/components/ui";
import { initials } from "@/lib/format";
import { NAVS, ROLE_SUB } from "@/lib/nav";
import { HOME, useSession } from "@/lib/session";

// The menu stays hidden on every screen size. Tap the logo in the top bar to open it;
// picking a page (or tapping outside) closes it again.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, token, setToken } = useSession();
  const signOut = useMutation(api.auth.signOut);
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const allowed = me ? NAVS[me.role].some(([h]) => h === path) : false;
  useEffect(() => {
    if (me === null) { setToken(""); router.replace("/login"); }
    else if (me && !allowed) router.replace(HOME[me.role]);
  }, [me, allowed, router, setToken]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open]);

  if (!me || !allowed) return <p className="loading">Loading…</p>;

  const out = async () => {
    try { await signOut({ token }); } catch {}
    setToken("");
    router.replace("/login");
  };
  const nav = NAVS[me.role];
  const here = nav.find(([h]) => h === path)?.[1] ?? "";

  return (
    <div className="app">
      <header className="topbar">
        <button className="logo-btn" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="crest" src="/crest.png" alt="" />
          <span className="word">Tarmac Luxury Apartments<small>{ROLE_SUB[me.role]}</small></span>
          <span className="menu-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg></span>
        </button>
        <span className="topbar-page">{here}</span>
      </header>

      <div className={`drawer-scrim ${open ? "on" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`drawer ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="drawer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="crest" src="/crest.png" alt="" />
          <div className="word">Tarmac Luxury Apartments<small>{ROLE_SUB[me.role]}</small></div>
          <button className="drawer-x" onClick={() => setOpen(false)} aria-label="Close menu" tabIndex={open ? 0 : -1}><Icon k="x" /></button>
        </div>
        <nav className="dnav">
          {nav.map(([href, label, icon]) => (
            <Link key={href} href={href} className="nl" aria-current={path === href ? "page" : undefined} onClick={() => setOpen(false)} tabIndex={open ? 0 : -1}>
              <Icon k={icon} />{label}
            </Link>
          ))}
        </nav>
        <div className="dwho">
          <div className="av">{initials(me.name)}</div>
          <div>{me.name}<small>{me.title}</small></div>
          <button className="out" onClick={out} tabIndex={open ? 0 : -1}>Sign out</button>
        </div>
      </aside>

      <main className="page">{children}</main>
    </div>
  );
}
