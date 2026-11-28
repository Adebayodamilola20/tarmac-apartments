"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/* ---------- icons (same strokes as the prototype) ---------- */
const P: Record<string, ReactNode> = {
  today: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4" /></>,
  res: <><path d="M8 2v4M16 2v4" /><rect x="3" y="4" width="18" height="17" rx="3" /><path d="m9 15 2 2 4-4" /></>,
  apt: <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" />,
  guests: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3" /></>,
  hk: <path d="M12 3v7M7 10h10l1 4H6zM6 14l-1 7h14l-1-7" />,
  pay: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20M6 15h4" /></>,
  exp: <path d="M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4" />,
  rep: <path d="M3 3v18h18M8 16v-5M13 16V8M18 16v-9" />,
  staff: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  ok: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  log: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12 5 5 9-10" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
};
export const Icon = ({ k }: { k: string }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{P[k]}</svg>
);

export const Pill = ({ cls, children }: { cls: "ok" | "late" | "bad" | "idle" | "dark"; children: ReactNode }) => (
  <span className={`pill ${cls}`}>{children}</span>
);

export const Count = ({ children }: { children: ReactNode }) => <span className="count">{children}</span>;

export function Card({ title, right, children, style }: { title: ReactNode; right?: ReactNode; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className="card" style={style}>
      <div className="head"><h2>{title}</h2>{right}</div>
      {children}
    </section>
  );
}

export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="pagehead">
      <div><h1>{title}</h1>{sub ? <p className="date">{sub}</p> : null}</div>
      {children ? <div className="btnrow">{children}</div> : null}
    </div>
  );
}

/* ---------- pop-up sheet: centred on desktop, bottom sheet on phones ---------- */
export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  const [mounted, setMounted] = useState(open);
  const [prevOpen, setPrevOpen] = useState(open);
  const box = useRef<HTMLDivElement>(null);

  // Mount at once when opened; on close, slide out first and unmount after the animation.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setMounted(true);
    else setShown(false);
  }

  // A close timer must never hide a sheet that has since been reopened.
  const openNow = useRef(open);
  useEffect(() => {
    openNow.current = open;
    if (open) {
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    const t = setTimeout(() => { if (!openNow.current) setMounted(false); }, 280);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    if (matchMedia("(pointer:fine)").matches) {
      setTimeout(() => box.current?.querySelector<HTMLElement>("input:not([type=checkbox]),select,textarea")?.focus(), 30);
    }
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);

  if (!mounted && !open) return null;
  return (
    <div className={`scrim ${shown ? "on" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" ref={box}>
        <button className="x" onClick={onClose} aria-label="Close"><Icon k="x" /></button>
        {children}
      </div>
    </div>
  );
}

/* ---------- toast ---------- */
type ToastFn = (text: string, sub?: string) => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; sub?: string; on: boolean }>({ text: "", on: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback<ToastFn>((text, sub) => {
    setT({ text, sub, on: true });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setT((x) => ({ ...x, on: false })), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div id="toast" className={`toast ${t.on ? "on" : ""}`} role="status" aria-live="polite">
        {t.text}{t.sub ? <small>{t.sub}</small> : null}
      </div>
    </ToastCtx.Provider>
  );
}
