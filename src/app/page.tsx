import Image from "next/image";
import Link from "next/link";
import logo from "./icon.jpeg";
import { db } from "@/lib/db";
import { getDictionary } from "@/lib/i18n/locale";
import { formatRupiah } from "@/lib/format";
import { LanguageToggle } from "@/components/language-toggle";

export const dynamic = "force-dynamic";

/** Brand logos shown in the landing marquees (files in /public/brands). */
const OIL_BRAND_LOGOS = [
  { name: "Fuchs", logo: "/brands/fuchs-logo.jpg" },
  { name: "Total", logo: "/brands/total-logo.png" },
  { name: "Castrol", logo: "/brands/castrol-logo.png" },
  { name: "Pertamina Lubricants", logo: "/brands/pertamina-lubricants-logo.png" },
];

const PARTS_BRAND_LOGOS = [
  { name: "Astra Otoparts", logo: "/brands/astra-otoparts-logo.png" },
  { name: "Bosch", logo: "/brands/bosch-logo.png" },
  { name: "Denso", logo: "/brands/denso-logo.png" },
  { name: "Indoparts", logo: "/brands/indoparts-logo.png" },
  { name: "NGK", logo: "/brands/NGK-Logo.png" },
];

const CAR_BRAND_LOGOS = [
  { name: "Toyota", logo: "/brands/toyota.png" },
  { name: "Honda", logo: "/brands/honda.png" },
  { name: "Suzuki", logo: "/brands/suzuki.png" },
  { name: "Daihatsu", logo: "/brands/daihatsu.png" },
  { name: "Isuzu", logo: "/brands/isuzu.png" },
  { name: "Hino", logo: "/brands/hino.png" },
  { name: "Mazda", logo: "/brands/mazda.png" },
  { name: "BMW", logo: "/brands/bmw.png" },
  { name: "Mercedes-Benz", logo: "/brands/mercedes-benz.png" },
  { name: "Opel", logo: "/brands/opel.png" },
];

export default async function LandingPage() {
  const t = await getDictionary();
  const [shop, services, items] = await Promise.all([
    db.shopSettings.findUnique({ where: { id: 1 } }).catch(() => null),
    db.standardPrice.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.stockItem.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
  ]);
  // Marquee banners: oil brand logos on top, car brands below (opposite direction).
  const oilBrands: MarqueeItem[] = OIL_BRAND_LOGOS.map((b) => ({ key: `o-${b.name}`, label: b.name, logo: b.logo }));
  const carBrands: MarqueeItem[] = CAR_BRAND_LOGOS.map((b) => ({ key: `c-${b.name}`, label: b.name, logo: b.logo }));
  const partsBrands: MarqueeItem[] = PARTS_BRAND_LOGOS.map((b) => ({ key: `p-${b.name}`, label: b.name, logo: b.logo }));
  const shopName = shop?.name?.trim() || t.brand;
  const currency = shop?.currency || "IDR";
  const address = [shop?.street, shop?.city].filter(Boolean).join(", ");

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "2rem 1.25rem 3rem" }}>
      <header
        className="row"
        style={{ justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}
      >
        <div className="row" style={{ gap: "0.5rem", alignItems: "center" }}>
          <Image src={logo} alt="" width={40} height={40} priority />
          <strong style={{ fontSize: "1.1rem" }}>{shopName}</strong>
        </div>
        <div className="row" style={{ alignItems: "center" }}>
          <LanguageToggle />
          <Link href="/login" className="btn-primary button-link">{t.catalog.staffLogin}</Link>
        </div>
      </header>

      <h1 style={{ marginBottom: "0.25rem" }}>{t.catalog.title}</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: "1.5rem" }}>{t.catalog.hero}</p>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.catalog.servicesTitle}</h2>
        {services.length === 0 ? (
          <p className="muted">{t.catalog.empty}</p>
        ) : (
          <div className="grid-cards">
            {services.map((s) => (
              <div key={s.id} className="card">
                <h3 style={{ marginTop: 0 }}>{s.name}</h3>
                {s.description ? <p className="muted">{s.description}</p> : null}
                <strong>{formatRupiah(Number(s.price), currency, t.locale)}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.catalog.productsTitle}</h2>
        {items.length === 0 ? (
          <p className="muted">{t.catalog.empty}</p>
        ) : (
          <div className="grid-cards">
            {items.map((p) => (
              <div key={p.id} className="card">
                <h3 style={{ marginTop: 0 }}>{p.name}</h3>
                <div className="muted">{p.category}</div>
                {p.description ? <p className="muted">{p.description}</p> : null}
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong>{formatRupiah(Number(p.price), currency, t.locale)}</strong>
                  <span className={`badge${Number(p.quantity) > 0 ? " badge-mechanic" : ""}`}>
                    {Number(p.quantity) > 0 ? t.catalog.available : t.catalog.outOfStock}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div style={{ marginBottom: "1.5rem" }}>
        <div className="muted" style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.35rem" }}>
          {t.catalog.workedWith}
        </div>
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <Marquee items={oilBrands} reverse />
          <Marquee items={carBrands} />
          <Marquee items={partsBrands} reverse />
        </div>
      </div>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.catalog.contactTitle}</h2>
        {address ? <p>{address}</p> : null}
        {shop?.phone ? <p>{shop.phone}</p> : null}
      </section>
    </main>
  );
}

interface MarqueeItem {
  key: string;
  label: string;
  logo?: string;
}

/** Seamless scrolling strip; duplicated content animates by exactly half its width. */
function Marquee({ items, reverse = false }: { items: MarqueeItem[]; reverse?: boolean }) {
  if (items.length === 0) return null;
  return (
    <div className="marquee" aria-hidden="true">
      <div className={`marquee-track${reverse ? " marquee-reverse" : ""}`}>
        {[...items, ...items].map((item, i) => (
          <span key={i} className="marquee-item">
            {item.logo ? (
              <Image src={item.logo} alt={item.label} width={90} height={28} className="marquee-logo" />
            ) : (
              item.label
            )}
            <span className="marquee-sep">&#10022;</span>
          </span>
        ))}
      </div>
    </div>
  );
}