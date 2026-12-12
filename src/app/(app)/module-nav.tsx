"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { findActiveGroup, isNavItemActive, type NavGroup } from "@/lib/navigation";

function LockBadge() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 opacity-80"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/**
 * Barre horizontale des modules du groupe actif (Clinique, Caisse, Admin…).
 * Remplace le tiroir du sidebar : un seul niveau de sous-navigation.
 */
export default function ModuleNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const group = findActiveGroup(groups, pathname);
  const items = group?.items.filter((item) => !item.barHidden) ?? [];
  if (!group || items.length < 2) return null;

  return (
    <nav aria-label={`Modules ${group.label}`} className="min-w-0 max-w-full">
      <ul className="flex items-center gap-1 overflow-x-auto rounded-[12px] border-2 border-accent/40 bg-card p-1.5 [scrollbar-width:none]">
        {items.map((item) => {
          const active = isNavItemActive(pathname, item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={item.locked ? "Non inclus dans votre formule" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-4 py-2 text-[15px] font-extrabold transition-colors ${
                  active
                    ? "bg-accent text-white"
                    : "text-muted hover:bg-bg hover:text-ink"
                }`}
              >
                {item.label}
                {item.locked ? <LockBadge /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
