"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { browserSupabase } from "@/lib/database/client";
import { reloadTo } from "@/lib/utils";
import { Notice } from "../ui/bits";
import { Button } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Logo } from "./logo";

export function LoginForm() {
  const params = useSearchParams();
  const db = browserSupabase();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "link" | null>(null);
  const [error, setError] = useState(params.get("error") === "link" ? "That sign-in link has expired or was already used. Request a new one." : "");
  const [sent, setSent] = useState("");

  const submit = async (kind: "password" | "link") => {
    if (!db || busy) return;
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter your email address.");
    if (kind === "password" && password.length < 8) return setError("Use a password with at least 8 characters.");
    setBusy(kind);
    const redirect = `${window.location.origin}/auth/callback`;
    try {
      if (kind === "link") {
        const { error: e } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (e) throw e;
        setSent(`We sent a sign-in link to ${email}. It works once, on this device.`);
      } else if (mode === "up") {
        const { data, error: e } = await db.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (e) throw e;
        if (data.session) reloadTo("/dashboard");
        else setSent(`Check ${email} for a link to confirm your account.`);
      } else {
        const { error: e } = await db.auth.signInWithPassword({ email, password });
        if (e) throw e;
        reloadTo("/dashboard");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Logo className="size-9" />
        <h1 className="mt-5 text-2xl font-semibold">{mode === "in" ? "Sign in to NexusNote" : "Create your account"}</h1>
        <p className="mt-1 text-muted">An account keeps workspaces in the cloud. You don&apos;t need one to use the demo or a private workspace in this browser.</p>
        {!db ? (
          <Notice className="mt-6">Accounts are turned off on this deployment because Supabase isn&apos;t configured. Everything else works, and notes are kept in this browser.</Notice>
        ) : sent ? <Notice className="mt-6">{sent}</Notice> : (
          <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void submit("password"); }}>
            <Segmented label="Sign in or create an account" value={mode} onChange={setMode} items={[{ value: "in", label: "Sign in" }, { value: "up", label: "Create account" }]} />
            <div><label htmlFor="email" className="text-sm font-medium">Email</label><input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" /></div>
            <div><label htmlFor="password" className="text-sm font-medium">Password</label><input id="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" /></div>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button type="submit" variant="primary" className="w-full" busy={busy === "password"}>{mode === "in" ? "Sign in" : "Create account"}</Button>
            <Button className="w-full" busy={busy === "link"} onClick={() => void submit("link")}>Email me a sign-in link</Button>
          </form>
        )}
        <Link href="/dashboard" className="mt-6 inline-block text-violet-text hover:underline">Continue without an account</Link>
      </div>
    </main>
  );
}
