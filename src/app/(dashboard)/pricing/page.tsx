import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listStandardPrices } from "@/services/pricing.service";
import { PricingManager } from "@/components/pricing-manager";

export default async function PricingPage() {
  const user = await requirePageUser();
  const prices = await listStandardPrices(can(user.role, "pricing:manage"));
  const rows = prices.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(p.price),
    description: p.description,
    active: p.active,
  }));

  return (
    <div>
      <PricingManager initialPrices={rows} canManage={can(user.role, "pricing:manage")} />
    </div>
  );
}
