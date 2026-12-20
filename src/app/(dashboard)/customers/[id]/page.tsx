import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getCustomer, listCustomerOptions } from "@/services/customer.service";
import { CustomerEditClient } from "@/components/customer-edit-client";
import { formatDate, formatPlate, formatRupiah } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/locale";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const { id } = await params;
  const customer = await getCustomer(id);
  if (!customer) notFound();
  const canDelete = can(user.role, "record:delete");
  const mergeTargets = canDelete ? await listCustomerOptions(customer.id) : [];

  return (
    <div>
      <h1 style={{ marginTop: "0.25rem" }}>{customer.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {[customer.contact, customer.email, customer.address].filter(Boolean).join(" | ") || "-"}
      </p>
      {customer.notes ? <p>{customer.notes}</p> : null}

      <div className="grid-cards" style={{ marginBottom: "1.25rem" }}>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.customers.kpi.visits}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{customer.records.length}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.customers.kpi.spend}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(customer.totalSpend, "IDR", t.locale)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.customers.kpi.outstanding}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(customer.outstanding, "IDR", t.locale)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.customers.kpi.lastVisit}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>
            {customer.lastVisit ? formatDate(customer.lastVisit, undefined, t.locale) : t.customers.kpi.never}
          </h2>
        </div>
      </div>

      <CustomerEditClient
        customer={{
          id: customer.id,
          name: customer.name,
          address: customer.address,
          contact: customer.contact,
          email: customer.email,
          notes: customer.notes,
        }}
        canEdit={can(user.role, "record:details")}
        canDelete={canDelete}
        mergeTargets={mergeTargets}
      />

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.customers.vehiclesTitle}</h2>
        {customer.vehicles.length === 0 ? (
          <p className="muted">{t.customers.noVehicles}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{t.vehicles.headers.plate}</th>
                <th>{t.vehicles.headers.vehicle}</th>
                <th>{t.customers.headers.visits}</th>
              </tr>
            </thead>
            <tbody>
              {customer.vehicles.map((v) => (
                <tr key={v.id}>
                  <td><strong>{formatPlate(v.plate)}</strong></td>
                  <td>{[v.brand, v.type, v.color].filter(Boolean).join(" ") || "-"}</td>
                  <td>{v.serviceRecords.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.customers.historyTitle}</h2>
        {customer.records.length === 0 ? (
          <p className="muted">{t.customers.noHistory}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{t.invoices.headers.date}</th>
                <th>{t.invoices.headers.plate}</th>
                <th>{t.invoices.headers.status}</th>
                <th>{t.vehicles.concern}</th>
                <th>{t.invoices.headers.number}</th>
              </tr>
            </thead>
            <tbody>
              {customer.records.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/vehicles/${r.id}`}>{formatDate(r.createdAt, undefined, t.locale)}</Link></td>
                  <td>{formatPlate(r.plate)}</td>
                  <td>
                    <span className={`badge badge-${r.status.toLowerCase()}`}>
                      {t.status.service[r.status]} ({r.status})
                    </span>
                  </td>
                  <td>{r.concern || "-"}</td>
                  <td>
                    {r.invoices.length === 0
                      ? "-"
                      : r.invoices.map((inv) => (
                          <div key={inv.id}>
                            <Link href={`/invoices/${inv.id}`}>{inv.invoiceNumber}</Link>{" "}
                            <span className="muted">{inv.status}</span>
                          </div>
                        ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
