"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/context";

export function LogoutButton() {
  const router = useRouter();
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setError(t.logout.failed);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError(t.logout.failedNetwork);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="row">
      {error ? <span className="error" role="alert">{error}</span> : null}
      <button type="button" disabled={busy} onClick={handleLogout}>
        {busy ? t.logout.loggingOut : t.logout.logout}
      </button>
    </span>
  );
}
