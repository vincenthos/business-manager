/** Bottom site footer bar (dashboard only): "<Shop name> All Rights Reserved <year>", all caps. */
export function SiteFooter({ shopName }: { shopName?: string }) {
  const name = shopName?.trim() || "Shop Manager";
  const text = `${name} All Rights Reserved ${new Date().getFullYear()}`;
  return (
    <footer className="site-footer">{text.toUpperCase()}</footer>
  );
}
