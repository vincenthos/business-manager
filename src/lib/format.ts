import { DEFAULT_TIMEZONE, toShopDateInputValue } from "@/lib/shop-time";

const DEFAULT_CURRENCY = "IDR";

export { DEFAULT_TIMEZONE };

export function formatRupiah(
  amount: number | string | { toString(): string },
  currency: string = DEFAULT_CURRENCY,
  locale: string = "en-US"
): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    // Never silently render Rp0 for bad data — surface the bug loudly.
    throw new Error(`formatRupiah received a non-finite amount: ${String(amount)}`);
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(
  date: Date | string,
  timeZone: string = DEFAULT_TIMEZONE,
  locale: string = "en-US"
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone,
  }).format(d);
}

export function formatDateTime(
  date: Date | string,
  timeZone: string = DEFAULT_TIMEZONE,
  locale: string = "en-US"
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(d);
}

/** `YYYY-MM-DD` in the shop timezone (defaults to Asia/Jakarta — see shop-time). */
export function toDateInputValue(
  date: Date | string,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return toShopDateInputValue(d, timeZone);
}

/** Display a (possibly decimal) stock quantity with its unit, trimming trailing zeros. */
export function formatQuantity(
  quantity: number | string | { toString(): string },
  unit?: string | null
): string {
  const num = Number(quantity);
  if (!Number.isFinite(num)) return "-";
  const rounded = Math.round(num * 1000) / 1000;
  const text = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return unit ? `${text} ${unit}` : text;
}

export function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase().replace(/\s+/g, " ");
}
