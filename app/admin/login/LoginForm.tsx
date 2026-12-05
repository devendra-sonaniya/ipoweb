"use client";

import { useState, type FormEvent } from "react";

export default function LoginForm({ next, expired }: { next: string; expired: boolean }) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(expired ? "Your session has ended. Please log in again." : "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setPassword("");
        window.location.assign(next);
        return;
      }
      setError(typeof data.message === "string" ? data.message : "Login failed. Try again.");
    } catch {
      setError("Network error. Check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-100 px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl border border-neutral-200 bg-[#fff] p-7 shadow-xl shadow-neutral-900/5 sm:p-8" noValidate>
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static brand mark */}
          <img src="/icon.jpg" alt="IPOWEB" width={72} height={72} className="size-[72px] rounded-full ring-4 ring-emerald-50" />
          <h1 className="mt-4 text-2xl font-black text-neutral-900">IPOWEB Admin</h1>
          <p className="mt-1 text-sm text-neutral-500">Enter the admin password to continue.</p>
        </div>

        <label htmlFor="admin-password" className="mt-7 block text-sm font-bold text-neutral-800">Password</label>
        <div className="relative mt-1.5">
          <input
            id="admin-password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            autoFocus
            required
            maxLength={256}
            value={password}
            onChange={(e) => { setPassword(e.target.value); if (error) setError(""); }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "login-error" : undefined}
            className={`w-full rounded-xl border bg-[#fff] py-3 pl-4 pr-20 text-[15px] text-neutral-900 outline-none focus:ring-2 ${error ? "border-rose-400 focus:ring-rose-500/20" : "border-neutral-300 focus:border-emerald-700 focus:ring-emerald-700/20"}`}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            className="absolute inset-y-1.5 right-1.5 rounded-lg px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>

        {error ? <p id="login-error" role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p> : null}

        <button type="submit" disabled={loading || !password} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 font-bold text-[#fff] transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? <><span className="size-4 animate-spin rounded-full border-2 border-[#fff]/40 border-t-[#fff]" aria-hidden="true" />Signing in…</> : "Login"}
        </button>
        <p className="mt-5 text-center text-xs text-neutral-400">Authorized IPOWEB administrators only.</p>
      </form>
    </main>
  );
}
