import Link from "next/link";
import Image from "next/image";
import logo from "../shop-logo-light.png";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { LogoutButton } from "@/components/logout-button";
import { LanguageToggle } from "@/components/language-toggle";
import { HeaderBackButton } from "@/components/header-back-button";
import { SiteFooter } from "@/components/site-footer";
import { getDictionary } from "@/lib/i18n/locale";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const shop = await db.shopSettings
    .findUnique({ where: { id: 1 }, select: { name: true } })
    .catch(() => null);
  const shopName = shop?.name?.trim();

  return (
    <div>
      <header className="shell-header no-print">
        <div className="shell-header-left" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <HeaderBackButton />
          <LanguageToggle homeOnly />
        </div>
        <nav className="shell-nav shell-header-center">
          <div className="row" style={{ gap: "0.5rem", alignItems: "center" }}>
            <Image src={logo} alt="" width={40} height={40} priority />
            <strong>
              <Link href="/dashboard">{shopName || t.brand}</Link>
            </strong>
            {shopName ? (
              <span className="muted" style={{ fontSize: "0.85em" }}>{t.brand}</span>
            ) : null}
          </div>
        </nav>
        <div className="row" style={{ justifySelf: "end" }}>
          <span className="muted">{user.username}</span>
          <span className={`badge badge-${user.role.toLowerCase()}`}>{t.status.role[user.role]}</span>
          <LogoutButton />
        </div>
      </header>
      <main className="shell-main">{children}</main>
      <SiteFooter shopName={shopName} />
    </div>
  );
}
