"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; locked?: boolean };

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      {items.map((it) => {
        const current = pathname === it.href || (it.href !== "/vendor" && it.href !== "/admin" && pathname.startsWith(it.href + "/"));
        return (
          <Link
            key={it.label}
            href={it.locked ? "/vendor/locked" : it.href}
            aria-current={current && !it.locked ? "page" : undefined}
            className={it.locked ? "st-locked" : undefined}
          >
            <span>{it.label}</span>
            {it.locked ? <span className="st-tag warn" style={{ padding: "1px 8px" }}>Locked</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
