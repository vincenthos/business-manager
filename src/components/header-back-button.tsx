"use client";

import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/context";

/**
 * Return button pinned to the left of the app bar.
 * Goes one level up: /vehicles/abc -> /vehicles, /invoices/1/edit -> /invoices/1;
 * top-level sections return to the dashboard. Hidden on the dashboard home.
 */
export function HeaderBackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLocale();

  if (pathname === "/dashboard") return null;

  const segments = pathname.split("/").filter(Boolean);
  const parent =
    segments.length > 1 ? `/${segments.slice(0, -1).join("/")}` : "/dashboard";

  return (
    <button type="button" onClick={() => router.push(parent)}>
      &larr; {t.common.back}
    </button>
  );
}
