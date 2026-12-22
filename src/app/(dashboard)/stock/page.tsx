import Link from "next/link";
import { StockKind } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getStockSummary, listStockItems } from "@/services/stock.service";
import { StockManager } from "@/components/stock-manager";
import { formatRupiah } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/locale";

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; kind?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;
  const kind =
    params.kind && (Object.values(StockKind) as string[]).includes(params.kind)
      ? (params.kind as StockKind)
      : undefined;

  const [result, summary] = await Promise.all([
    listStockItems(q, { page, pageSize: 50, kind }),
    getStockSummary(),
  ]);
  const rows = result.items.map((i) => ({
    id: i.id,
    name: i.name,
    tags: i.tags,
    kind: i.kind,
    quality: i.quality,
    unit: i.unit,
    quantity: Number(i.quantity),
    minStock: Number(i.minStock),
    price: Number(i.price),
    description: i.description,
  }));

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pagerHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (kind) sp.set("kind", kind);
    sp.set("page", String(p));
    return `/stock?${sp.toString()}`;
  };

  return (
    <div>
      <StockManager
        initialItems={rows}
        canManage={can(user.role, "stock:manage")}
        canCreate={can(user.role, "stock:create")}
      >
      <div className="grid-cards" style={{ marginBottom: "1.25rem" }}>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.stock.kpi.items}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{summary.totalItems}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.stock.kpi.lowStock}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{summary.lowCount}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.stock.kpi.outOfStock}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{summary.outCount}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.stock.kpi.inventoryValue}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.inventoryValue, "IDR", t.locale)}</h2>
        </div>
      </div>

      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <label>
          <span className="muted">{t.stock.searchLabel} </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder={t.stock.searchPlaceholder} />
        </label>
        <select name="kind" aria-label={t.stock.kindLabel} defaultValue={kind ?? ""}>
          <option value="">{t.stock.tabs.all} ({summary.totalItems})</option>
          <option value="PART">{t.stock.tabs.spareParts} ({summary.partCount})</option>
          <option value="CONSUMABLE">{t.stock.tabs.consumables} ({summary.consumableCount})</option>
          <option value="OIL">{t.stock.tabs.oil} ({summary.oilCount})</option>
        </select>
        <button type="submit">{t.common.search}</button>
      </form>
      </StockManager>
      {totalPages > 1 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          {page > 1 ? <Link href={pagerHref(page - 1)}>&larr; {t.common.previous}</Link> : null}
          <span className="muted">
            {t.common.pageInfo(page, totalPages, result.total)}
          </span>
          {page < totalPages ? <Link href={pagerHref(page + 1)}>{t.common.next} &rarr;</Link> : null}
        </div>
      ) : null}
    </div>
  );
}
