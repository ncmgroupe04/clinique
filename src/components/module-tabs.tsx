"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type ModuleTab = { href: string; label: string };

/**
 * Onglets secondaires à l'intérieur d'un module (ex. Ordonnances / Historique).
 * Le chemin est comparé exactement : chaque onglet a sa propre route.
 */
export default function ModuleTabs({ items }: { items: ModuleTab[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Sections du module" className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-card p-1.5 [scrollbar-width:none]">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-bold transition-colors ${
              active
                ? "bg-accent-light text-accent-text"
                : "text-muted hover:bg-bg hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
