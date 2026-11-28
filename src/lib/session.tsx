"use client";

import { ConvexProvider, ConvexReactClient, useQuery } from "convex/react";
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { api } from "@convex/_generated/api";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
const KEY = "tla-session";

// The session token lives in this browser only. Every Convex call sends it, and the
// server checks it (and the person's role) before doing anything.
const listeners = new Set<() => void>();
const read = () => {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
};
const write = (t: string) => {
  try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch {}
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) l(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
};

type Me = { _id: string; name: string; role: "director" | "manager" | "housekeeper" | "security"; title: string };
type Session = {
  token: string;
  me: Me | null | undefined; // undefined while loading
  setToken: (t: string) => void;
};

const Ctx = createContext<Session | null>(null);

function SessionInner({ children }: { children: ReactNode }) {
  // null until the browser has been read (first paint after a reload), so a reload
  // shows "Loading…" instead of treating the person as signed out.
  const stored = useSyncExternalStore<string | null>(subscribe, read, () => null);
  const token = stored ?? "";
  const me = useQuery(api.auth.me, token ? { token } : "skip");
  const setToken = useCallback((t: string) => write(t), []);
  const value = useMemo(() => ({ token, me: stored === null ? undefined : token ? me : null, setToken }), [stored, token, me, setToken]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ConvexProvider client={convex}>
      <SessionInner>{children}</SessionInner>
    </ConvexProvider>
  );
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside Providers");
  return s;
}

export const HOME: Record<Me["role"], string> = {
  director: "/overview",
  manager: "/today",
  housekeeper: "/jobs",
  security: "/gate",
};
