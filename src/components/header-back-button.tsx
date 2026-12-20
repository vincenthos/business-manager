"use client";

import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/context";

/** Return button pinned to the left of the app bar; hidden on the dashboard home. */
export function HeaderBackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLocale();

  if (pathname === "/dashboard") return null;

  return (
    <button type="button" onClick={() => router.push("/dashboard")}>
      &larr; {t.common.back}
    </button>
  );
}
