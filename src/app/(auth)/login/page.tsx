import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import logo from "../../icon.jpeg";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";
import { getDictionary } from "@/lib/i18n/locale";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const t = await getDictionary();

  return (
    <main className="login-card">
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <Image src={logo} alt="" width={48} height={48} priority />
        <h1 style={{ margin: 0 }}>{t.brand}</h1>
        <div style={{ marginLeft: "auto" }}>
          <LanguageToggle />
        </div>
      </div>
      <p className="muted">{t.login.subtitle}</p>
      <LoginForm />
      <div style={{ marginTop: "1rem", textAlign: "center" }}>
        <Link href="/catalog" className="muted">{t.catalog.viewCatalog}</Link>
      </div>
    </main>
  );
}
