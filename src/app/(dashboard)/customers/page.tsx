import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { listCustomers } from "@/services/customer.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/locale";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;

  const result = await listCustomers(q, { page, pageSize: 25 });
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pagerHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    sp.set("page", String(p));
    return `/customers?${sp.toString()}`;
  };

  return (
    <div>
      <h1>{t.customers.title}</h1>

      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <input type="search" name="q" defaultValue={q ?? ""} placeholder={t.customers.searchPlaceholder} />
        <button type="submit">{t.common.search}</button>
      </form>

      <section className="section">
        <table>
          <thead>
            <tr>
              <th>{t.customers.headers.name}</th>
              <th>{t.customers.headers.contact}</th>
              <th>{t.customers.headers.vehicles}</th>
              <th>{t.customers.headers.visits}</th>
              <th>{t.customers.headers.lastVisit}</th>
              <th>{t.customers.headers.spend}</th>
              <th>{t.customers.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.length === 0 ? (
              <tr><td colSpan={7} className="muted">{t.customers.empty}</td></tr>
            ) : (
              result.items.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>
                    {c.contact || "-"}
                    {c.email ? <div className="muted">{c.email}</div> : null}
                  </td>
                  <td>{c.vehicleCount}</td>
                  <td>{c.recordCount}</td>
                  <td>{c.lastVisit ? formatDate(c.lastVisit, undefined, t.locale) : "-"}</td>
                  <td>{formatRupiah(c.totalSpend, "IDR", t.locale)}</td>
                  <td>
                    <Link href={`/customers/${c.id}`} className="action-btn">{t.customers.open}</Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {totalPages > 1 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          {page > 1 ? <Link href={pagerHref(page - 1)}>&larr; {t.common.previous}</Link> : null}
          <span className="muted">{t.common.pageInfo(page, totalPages, result.total)}</span>
          {page < totalPages ? <Link href={pagerHref(page + 1)}>{t.common.next} &rarr;</Link> : null}
        </div>
      ) : null}
    </div>
  );
}
