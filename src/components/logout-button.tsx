"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setError("Logout failed. Please try again.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Logout failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="row">
      {error ? <span className="error" role="alert">{error}</span> : null}
      <button type="button" disabled={busy} onClick={handleLogout}>
        {busy ? "Logging out..." : "Logout"}
      </button>
    </span>
  );
}
