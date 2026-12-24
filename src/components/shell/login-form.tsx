"use client";
import Link from "next/link";
import { useState } from "react";
import { isAuthError } from "@neon/auth/next";
import { browserAuth } from "@/lib/database/client";
import { cloudEnabled } from "@/lib/database/neon";
import { reloadTo } from "@/lib/utils";
import { openCloudNext } from "@/stores/workspace";
import { Notice } from "../ui/bits";
import { Button } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Logo } from "./logo";

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match an account.",
  user_already_exists: "That email already has an account. Sign in instead.",
  email_exists: "That email already has an account. Sign in instead.",
  over_request_rate_limit: "Too many tries. Wait a minute, then try again.",
  over_email_send_rate_limit: "Too many codes requested. Wait a minute, then try again.",
};

function explain(error: unknown, usedCode: boolean) {
  if (!isAuthError(error)) return "Couldn't reach the sign-in service. Check your connection and try again.";
  const known = MESSAGES[error.code ?? ""];
  if (usedCode && !error.code?.startsWith("over_") && (error.status ?? 500) < 500) return "That code is wrong or has expired. Check it, or send a new one.";
  return known ?? (error.message || "Sign-in didn't work. Try again.");
}

export function LoginForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "send" | "code" | null>(null);
  const [error, setError] = useState("");
  const [code, setCode] = useState<string | null>(null); // null until a code has been sent

  const submit = async (kind: "password" | "send" | "code") => {
    if (busy) return;
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter your email address.");
    if (kind === "password" && password.length < 8) return setError("Use a password with at least 8 characters.");
    if (kind === "code" && !code?.trim()) return setError("Enter the code from the email.");
    setBusy(kind);
    const auth = browserAuth();
    try {
      if (kind === "send") {
        await auth.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
        setCode("");
        return;
      }
      if (kind === "code") await auth.signIn.emailOtp({ email, otp: code!.trim() });
      else if (mode === "up") await auth.signUp.email({ email, password, name: email.split("@")[0]! });
      else await auth.signIn.email({ email, password });
      openCloudNext();
      reloadTo("/dashboard");
    } catch (e) {
      setError(explain(e, kind === "code"));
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
        {!cloudEnabled ? (
          <Notice className="mt-6">Accounts are turned off on this deployment because Neon isn&apos;t configured. Everything else works, and notes are kept in this browser.</Notice>
        ) : code !== null ? (
          <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void submit("code"); }}>
            <p>We sent a sign-in code to <span className="font-medium">{email}</span>. It can take a minute to arrive.</p>
            <div><label htmlFor="code" className="text-sm font-medium">Code</label><input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} className="field mt-1.5" /></div>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button type="submit" variant="primary" className="w-full" busy={busy === "code"}>Sign in</Button>
            <Button className="w-full" busy={busy === "send"} onClick={() => void submit("send")}>Send a new code</Button>
            <Button variant="ghost" className="w-full" onClick={() => { setCode(null); setError(""); }}>Use another email or a password</Button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void submit("password"); }}>
            <Segmented label="Sign in or create an account" value={mode} onChange={setMode} items={[{ value: "in", label: "Sign in" }, { value: "up", label: "Create account" }]} />
            <div><label htmlFor="email" className="text-sm font-medium">Email</label><input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" /></div>
            <div><label htmlFor="password" className="text-sm font-medium">Password</label><input id="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" /></div>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button type="submit" variant="primary" className="w-full" busy={busy === "password"}>{mode === "in" ? "Sign in" : "Create account"}</Button>
            <Button className="w-full" busy={busy === "send"} onClick={() => void submit("send")}>Email me a sign-in code</Button>
          </form>
        )}
        <Link href="/dashboard" className="mt-6 inline-block text-violet-text hover:underline">Continue without an account</Link>
      </div>
    </main>
  );
}
