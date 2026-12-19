"use client";

import { useLocale } from "@/lib/i18n/context";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLocale();
  return (
    <div>
      <h1>{t.system.errorTitle}</h1>
      <p className="error" role="alert">
        {t.system.errorDesc}
      </p>
      <button type="button" onClick={() => reset()}>
        {t.system.tryAgain}
      </button>
    </div>
  );
}
