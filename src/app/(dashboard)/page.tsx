import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n/locale";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const t = await getDictionary();
  const isAdmin = user.role === Role.ADMIN;

  return (
    <div>
      <h1>{t.dashboard.title}</h1>
      <div className="grid-cards">
        <Link href="/vehicles" className="card">
          <h3>{t.dashboard.vehiclesTitle}</h3>
          <p className="muted">{t.dashboard.vehiclesDesc}</p>
        </Link>
        <Link href="/stock" className="card">
          <h3>{t.dashboard.stockTitle}</h3>
          <p className="muted">{t.dashboard.stockDesc}</p>
        </Link>
        <Link href="/pricing" className="card">
          <h3>{t.dashboard.pricingTitle}</h3>
          <p className="muted">{t.dashboard.pricingDesc}</p>
        </Link>
        {isAdmin ? (
          <>
            <Link href="/invoices" className="card">
              <h3>{t.dashboard.invoicesTitle}</h3>
              <p className="muted">{t.dashboard.invoicesDesc}</p>
            </Link>
            <Link href="/finance" className="card">
              <h3>{t.dashboard.financeTitle}</h3>
              <p className="muted">{t.dashboard.financeDesc}</p>
            </Link>
            <Link href="/admin" className="card">
              <h3>{t.dashboard.adminTitle}</h3>
              <p className="muted">{t.dashboard.adminDesc}</p>
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}
