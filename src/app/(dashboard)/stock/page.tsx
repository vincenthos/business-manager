import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listStockItems } from "@/services/stock.service";
import { StockManager } from "@/components/stock-manager";

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const user = await requirePageUser();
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
      <h1>Stock Inventory</h1>
      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <label>
          <span className="muted">Search </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder="Name or category" />
        </label>
        <button type="submit">Search</button>
      </form>
      <StockManager initialItems={rows} isAdmin={user.role === Role.ADMIN} />
      {totalPages > 1 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          {page > 1 ? <Link href={pagerHref(page - 1)}>&larr; Previous</Link> : null}
          <span className="muted">
            Page {page} of {totalPages} ({result.total} items)
          </span>
          {page < totalPages ? <Link href={pagerHref(page + 1)}>Next &rarr;</Link> : null}
        </div>
      ) : null}
    </div>
  );
}
