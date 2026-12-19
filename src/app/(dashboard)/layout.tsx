import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
import { LanguageToggle } from "@/components/language-toggle";
import { getDictionary } from "@/lib/i18n/locale";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const t = await getDictionary();

  return (
    <div>
      <header className="shell-header no-print">
        <nav className="shell-nav">
          <strong>
            <Link href="/">{t.brand}</Link>
          </strong>
        </nav>
        <div className="row">
          <LanguageToggle />
          <span className="muted">{user.username}</span>
          <span className={`badge badge-${user.role.toLowerCase()}`}>{t.status.role[user.role]}</span>
          <LogoutButton />
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  );
}
