import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const isAdmin = user.role === Role.ADMIN;

  return (
    <div>
      <header className="shell-header no-print">
        <nav className="shell-nav">
          <strong>
            <Link href="/">Shop Manager</Link>
          </strong>
          <Link href="/vehicles">Vehicles</Link>
          <Link href="/stock">Stock</Link>
          <Link href="/pricing">Pricing</Link>
          {isAdmin ? (
            <>
              <Link href="/invoices">Invoices</Link>
              <Link href="/finance">Finance</Link>
              <Link href="/admin">Admin</Link>
            </>
          ) : null}
        </nav>
        <div className="row">
          <span className="muted">
            {user.username} ({user.role})
          </span>
          <LogoutButton />
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  );
}
