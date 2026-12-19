import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listStockItems } from "@/services/stock.service";
import { StockManager } from "@/components/stock-manager";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;

  const result = await listStockItems(q, { page, pageSize: 50 });
  const rows = result.items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    quantity: i.quantity,
    price: Number(i.price),
    description: i.description,
  }));

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pagerHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    sp.set("page", String(p));
    return `/stock?${sp.toString()}`;
  };

  return (
    <div>
      <BackLink href="/">{t.system.backToDashboard}</BackLink>
      <h1>{t.stock.title}</h1>
      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <label>
          <span className="muted">{t.stock.searchLabel} </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder={t.stock.searchPlaceholder} />
        </label>
        <button type="submit">{t.common.search}</button>
      </form>
      <StockManager initialItems={rows} isAdmin={user.role === Role.ADMIN} />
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
