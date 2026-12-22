import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listStandardPrices } from "@/services/pricing.service";
import { PricingManager } from "@/components/pricing-manager";
import { getDictionary } from "@/lib/i18n/locale";

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; active?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const canManage = can(user.role, "pricing:manage");
  const active =
    params.active === "1" ? true : params.active === "0" ? false : undefined;

  const prices = await listStandardPrices(canManage, { search: q, active });
  const rows = prices.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(p.price),
    description: p.description,
    active: p.active,
  }));

  return (
    <div>
      <PricingManager initialPrices={rows} canManage={canManage}>
        <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder={t.pricing.searchPlaceholder}
          />
          {canManage ? (
            <select name="active" defaultValue={params.active ?? ""} aria-label={t.pricing.active}>
              <option value="">{t.common.all}</option>
              <option value="1">{t.pricing.active}</option>
              <option value="0">{t.pricing.inactiveLabel}</option>
            </select>
          ) : null}
          <button type="submit">{t.common.search}</button>
        </form>
      </PricingManager>
    </div>
  );
}
