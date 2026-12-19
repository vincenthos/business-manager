import Link from "next/link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function DashboardNotFound() {
  const t = await getDictionary();
  return (
    <div>
      <h1>{t.system.notFoundTitle}</h1>
      <p className="muted">{t.system.notFoundDesc}</p>
      <Link href="/">{t.system.backToDashboard}</Link>
    </div>
  );
}
