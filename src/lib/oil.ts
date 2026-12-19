/** Name/category fragments that mark a stock item as oil or another fluid. */
export const OIL_TERMS = ["oil", "oli", "fluid"] as const;

export function isOilItem(item: { name: string; category?: string | null }): boolean {
  const haystack = `${item.name} ${item.category ?? ""}`.toLowerCase();
  return OIL_TERMS.some((term) => haystack.includes(term));
}
