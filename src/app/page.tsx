"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { HOME, useSession } from "@/lib/session";

// Sends each person to their own home screen, or to sign in.
export default function Home() {
  const { me } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (me === null) router.replace("/login");
    else if (me) router.replace(HOME[me.role]);
  }, [me, router]);
  return <p className="loading">Loading…</p>;
}
