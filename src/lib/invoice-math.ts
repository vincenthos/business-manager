/**
 * Pure invoice arithmetic, shared by the server (services) and the client
 * (invoice editor preview) so both always agree. No server-only imports here.
 */

export interface InvoiceItemCalculationInput {
  quantity: number;
  unitPrice: number;
}

export interface InvoiceTotals {
  itemTotals: number[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

/** Sanitized quantity: positive decimal rounded to 3dp (consumables may be fractional). */
export function sanitizeQuantity(quantity: number): number {
  const n = Number(quantity);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.round(n * 1000) / 1000;
}

/** Sanitized unit price: finite number >= 0, rounded to 2dp. */
export function sanitizeUnitPrice(unitPrice: number): number {
  const price = Number(unitPrice);
  if (!Number.isFinite(price)) return 0;
  return Math.round(Math.max(0, price) * 100) / 100;
}

/** Pure server-side totals calculator (never trust client-submitted totals). */
export function calculateInvoiceTotals(
  items: InvoiceItemCalculationInput[],
  discount = 0,
  tax = 0
): InvoiceTotals {
  const itemTotals = items.map((item) => {
    const qty = sanitizeQuantity(item.quantity);
    const price = sanitizeUnitPrice(item.unitPrice);
    return Math.round(qty * price * 100) / 100;
  });
  const subtotal = Math.round(itemTotals.reduce((acc, v) => acc + v, 0) * 100) / 100;
  const safeDiscount = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const safeTax = Math.max(0, Number(tax) || 0);
  const total = Math.round((subtotal - safeDiscount + safeTax) * 100) / 100;

  return {
    itemTotals,
    subtotal,
    discount: safeDiscount,
    tax: safeTax,
    total,
  };
}

export function formatInvoiceNumber(prefix: string, year: number, sequenceNo: number): string {
  const cleanPrefix = prefix.trim().toUpperCase() || "INV";
  return `${cleanPrefix}-${year}-${String(sequenceNo).padStart(4, "0")}`;
}
