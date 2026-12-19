import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listStandardPrices } from "@/services/pricing.service";
import { PricingManager } from "@/components/pricing-manager";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function PricingPage() {
  const user = await requirePageUser();
  const t = await getDictionary();
  const prices = await listStandardPrices(user.role === Role.ADMIN);
  const rows = prices.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(p.price),
    description: p.description,
    active: p.active,
  }));

  return (
    <div>
      <BackLink href="/">{t.system.backToDashboard}</BackLink>
      <h1>{t.pricing.title}</h1>
      <PricingManager initialPrices={rows} isAdmin={user.role === Role.ADMIN} />
    </div>
  );
}
