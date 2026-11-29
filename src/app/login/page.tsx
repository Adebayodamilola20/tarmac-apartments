"use client";

import { useAction } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@convex/_generated/api";
import { useToast } from "@/components/ui";
import { first } from "@/lib/format";
import { HOME, useSession } from "@/lib/session";

// Photos from tarmacsecurity.ng (their own slider), with the phone-number banner cropped off.
const SLIDES = ["/login/slide-1.jpg", "/login/slide-2.jpg", "/login/slide-3.jpg"];
const SLIDE_MS = 6000;

export default function Login() {
  const { me, setToken } = useSession();
  const signIn = useAction(api.auth.signIn);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState(0);
  // False until the page's code has loaded. Until then the button can't be pressed,
  // so a quick tap on a slow phone never does nothing (or puts the password in the address).
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [justSignedIn, setJustSignedIn] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!me) return;
    if (justSignedIn) toast(`Signed in. Welcome, ${first(me.name)}.`);
    router.replace(HOME[me.role]);
  }, [me, router, justSignedIn, toast]);

  // Slideshow: moves on every few seconds, and stays still for people who turn motion off.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setSlide((slide + 1) % SLIDES.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [slide]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    try {
      const r = await signIn({ email, password });
      if ("error" in r) setError(r.error);
      else { setJustSignedIn(true); setToken(r.token); }
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-art">
        <div className="auth-slides" aria-hidden="true">
          {SLIDES.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className={i === slide ? "on" : ""} />
          ))}
        </div>
        <div className="auth-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="crest" src="/crest.png" alt="" />
          <span>Tarmac Luxury Apartments</span>
        </div>
        <div className="auth-copy">
          <p className="auth-kicker">Staff portal</p>
          <h1>Every apartment,<br />every guest,<br /><em>one place.</em></h1>
        </div>
        <div className="auth-bottom">
          <p>Tarmac. <span>Obviously the best.</span></p>
          <div className="auth-dots">
            {SLIDES.map((src, i) => (
              <button key={src} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={i === slide} onClick={() => setSlide(i)}>
                <i key={i === slide ? `on-${slide}` : "off"} />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="auth-side">
        <form className="auth-form" method="post" onSubmit={submit} noValidate>
          <h2>Sign in</h2>
          <p className="muted">Use the email and password you were given. You&apos;ll only see your own work.</p>
          <label className="field"><span>Email</span>
            <input type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field"><span>Password</span>
            <span className="pw">
              <input type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          {error ? <div className="msg bad" role="alert">{error}</div> : null}
          <button className="btn go wide" disabled={busy || !ready}>{busy ? "Signing in…" : ready ? "Sign in" : "Loading…"}</button>
          <p className="auth-foot">Staff only.</p>
        </form>
      </section>
    </div>
  );
}
