import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const isAdmin = user.role === Role.ADMIN;

  return (
    <div>
      <h1>Dashboard</h1>
      <div className="grid-cards">
        <Link href="/vehicles" className="card">
          <h3>Vehicle Records</h3>
          <p className="muted">Log vehicles, service status, and workshop timeline.</p>
        </Link>
        <Link href="/stock" className="card">
          <h3>Stock Inventory</h3>
          <p className="muted">Manage parts, products, quantities, and stock movements.</p>
        </Link>
        <Link href="/pricing" className="card">
          <h3>Standard Pricing</h3>
          <p className="muted">Service pricing reference for mechanics.</p>
        </Link>
        {isAdmin ? (
          <>
            <Link href="/invoices" className="card">
              <h3>Invoices</h3>
              <p className="muted">Create drafts, issue invoices, track payments, export PDFs.</p>
            </Link>
            <Link href="/finance" className="card">
              <h3>Finance Manager</h3>
              <p className="muted">Track revenue, expenses, and net profit by period.</p>
            </Link>
            <Link href="/admin" className="card">
              <h3>Admin Panel</h3>
              <p className="muted">Manage users, shop settings, and audit logs.</p>
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}
