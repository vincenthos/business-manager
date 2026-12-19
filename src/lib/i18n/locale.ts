import { cache } from "react";
import { cookies } from "next/headers";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  dictionaries,
  isLocale,
  type Locale,
} from "@/lib/i18n/dictionaries";

/** Server-side locale from the `bm_locale` cookie (default: en). Request-cached. */
export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
});

/** Server-side dictionary for the current request locale. */
export const getDictionary = cache(async () => dictionaries[await getLocale()]);
