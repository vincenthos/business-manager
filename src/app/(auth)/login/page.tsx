import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";
import { getDictionary } from "@/lib/i18n/locale";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  const t = await getDictionary();

  return (
    <main className="login-card">
      <h1 style={{ marginTop: 0 }}>{t.brand}</h1>
      <p className="muted">{t.login.subtitle}</p>
      <LoginForm />
      <div style={{ textAlign: "right", marginTop: "1rem" }}>
        <LanguageToggle />
      </div>
    </main>
  );
}
