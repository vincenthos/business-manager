"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/dictionaries";
import { useLocale } from "@/lib/i18n/context";

const LABELS: Record<Locale, string> = { en: "EN", id: "ID" };

export function LanguageToggle({ homeOnly = false }: { homeOnly?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const { locale } = useLocale();

  // With homeOnly, the toggle shows only on the landing page and the
  // dashboard home, not on every page of the staff app.
  if (homeOnly && pathname !== "/" && pathname !== "/dashboard") return null;

  function switchTo(next: Locale) {
    if (next === locale) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax${secure}`;
    router.refresh();
  }

  return (
    <span className="lang-toggle" role="group" aria-label="Language / Bahasa">
      {SUPPORTED_LOCALES.map((loc) => (
        <button
          key={loc}
          type="button"
          aria-pressed={loc === locale}
          className={loc === locale ? "is-active" : undefined}
          onClick={() => switchTo(loc)}
        >
          {LABELS[loc]}
        </button>
      ))}
    </span>
  );
}
