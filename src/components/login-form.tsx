"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/context";

export function LoginForm() {
  const router = useRouter();
  const { t } = useLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error || (res.status >= 500 ? t.login.serverError : t.login.loginFailed));
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t.login.networkError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem" }}>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <label style={{ display: "grid", gap: "0.25rem" }}>
        <span>{t.login.username}</span>
        <input name="username"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          autoFocus
          autoComplete="username"
        />
      </label>
      <label style={{ display: "grid", gap: "0.25rem" }}>
        <span>{t.login.password}</span>
        <input name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
      </label>
      <button type="submit" className="btn-primary" disabled={loading}>
        {loading ? t.login.signingIn : t.login.signIn}
      </button>
    </form>
  );
}
