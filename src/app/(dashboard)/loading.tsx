import { getDictionary } from "@/lib/i18n/locale";

export default async function DashboardLoading() {
  const t = await getDictionary();
  return (
    <div>
      <h1>{t.system.loading}</h1>
      <p className="muted">{t.system.loadingDesc}</p>
    </div>
  );
}
