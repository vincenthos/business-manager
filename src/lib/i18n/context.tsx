"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dictionaries, type Dictionary, type Locale } from "@/lib/i18n/dictionaries";

interface LocaleContextValue {
  locale: Locale;
  t: Dictionary;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  t: dictionaries.en,
});

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const value = useMemo<LocaleContextValue>(
    () => ({ locale, t: dictionaries[locale] }),
    [locale]
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/** Client hook: `const { locale, t } = useLocale();` then t.vehicles.title etc. */
export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
