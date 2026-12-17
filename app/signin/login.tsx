"use client";
import { useState } from "react";
export default function Login() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="entry">
      <section className="panel">
        <div className="brand">
          <svg viewBox="0 0 36 32" width="34" fill="currentColor">
            <path d="M0 30 8 2h8L8 30zm11 0 6-21 8 14-2 7zm10-28h8l-4 14-6-10zm5 28 8-28h2l-8 28z" />
          </svg>
          <span>NEXORA</span>
        </div>
        <h1>Sign in</h1>
        <p>Use your workspace account to continue.</p>
        <form
          method="post"
          action="/api/session"
          className="editor"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            const form = new FormData(e.currentTarget);
            try {
              const res = await fetch("/api/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "login",
                  email: form.get("email"),
                  password: form.get("password"),
                }),
              });
              if (res.ok) {
                window.location.replace("/");
                return;
              }
              setError(
                res.status === 429
                  ? "Too many attempts. Try again later."
                  : res.status === 503
                    ? "Sign-in is temporarily unavailable."
                    : "Check your credentials and workspace access.",
              );
            } catch {
              setError("Could not reach the server.");
            }
            setBusy(false);
          }}
        >
          <label>
            Email
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          <button className="primary control" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
