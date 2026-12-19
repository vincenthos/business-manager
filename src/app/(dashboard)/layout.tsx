import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();

  return (
    <div>
      <header className="shell-header no-print">
        <nav className="shell-nav">
          <strong>
            <Link href="/">Shop Manager</Link>
          </strong>
        </nav>
        <div className="row">
          <span className="muted">{user.username}</span>
          <span className={`badge badge-${user.role.toLowerCase()}`}>{user.role}</span>
          <LogoutButton />
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  );
}
