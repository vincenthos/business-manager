import Link from "next/link";
import type { ReactNode } from "react";

/** Consistent secondary back button used at the top of sub-pages. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="button-link" style={{ marginBottom: "1rem" }}>
      &larr; {children}
    </Link>
  );
}
