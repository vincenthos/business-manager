/** Bottom site footer bar: "<Shop name> All Rights Reserved <year>". */
export function SiteFooter({ shopName }: { shopName?: string }) {
  const name = shopName?.trim() || "Business Manager";
  return (
    <footer className="site-footer">
      {name} All Rights Reserved {new Date().getFullYear()}
    </footer>
  );
}
