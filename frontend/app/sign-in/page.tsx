"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign in.");
      const next = new URLSearchParams(window.location.search).get("next") || "/";
      const destination = new URL(next, window.location.origin);
      router.replace(next.startsWith("/") && destination.origin === window.location.origin ? destination.pathname + destination.search : "/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
    <Card className="w-full max-w-sm">
      <CardHeader><CardTitle>Sign in to InnSync</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={(event) => void signIn(event)} className="space-y-4">
          <p className="text-sm text-muted-foreground">Use your staff account to access your InnSync workspace.</p>
          <label className="block space-y-1 text-sm">Email<Input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="block space-y-1 text-sm">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        </form>
      </CardContent>
    </Card>
  </main>;
}
