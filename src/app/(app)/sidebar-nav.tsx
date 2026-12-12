"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, type NavGroup, type NavIcon } from "@/lib/navigation";
import LogoutButton from "./logout-button";

type Role = "platform_admin" | "structure_admin" | "cashier" | "docteur";

function Icon({ name }: { name: NavIcon }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "ticket":
      return (
        <svg {...common}>
          <path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a2.5 2.5 0 0 0 0 5v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2.5 2.5 0 0 0 0-5z" />
        </svg>
      );
    case "history":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "tag":
      return (
        <svg {...common}>
          <path d="M20 12l-8 8-8-8V4h8z" />
          <circle cx="8" cy="8" r="1.4" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 20a5.5 5.5 0 0 1 11 0M17 11.5a3 3 0 1 0-1.5-5.6M21 20a5 5 0 0 0-4-4.9" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        </svg>
      );
    case "admin":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "care":
      return (
        <svg {...common}>
          <path d="M12 3v18M3 12h18" />
        </svg>
      );
    case "invoice":
      return (
        <svg {...common}>
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M9 11h7M9 15h7M9 19h4" />
        </svg>
      );
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case "ordonnance":
      return (
        <svg {...common}>
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M12 9v6M9 12h6" />
        </svg>
      );
    case "subscription":
      return (
        <svg {...common}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20" />
        </svg>
      );
    case "journal":
      return (
        <svg {...common}>
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M9 12h6M9 16h6M9 8h3" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...common}>
          <path d="M3 7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <path d="M16 12h.01M3 9h17" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9z" />
          <path d="M10 21h4" />
        </svg>
      );
    case "printer":
      return (
        <svg {...common}>
          <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <rect x="6" y="14" width="12" height="7" rx="1" />
        </svg>
      );
  }
}

export default function SidebarNav({
  role,
  groups,
  fullName,
}: {
  role: Role;
  groups: NavGroup[];
  fullName?: string | null;
}) {
  const pathname = usePathname();
  const ticketAccess = role === "structure_admin" || role === "cashier" || role === "platform_admin";

  return (
    <aside className="print:hidden sticky top-0 flex h-screen w-[104px] shrink-0 flex-col items-center overflow-hidden bg-ink pb-3 pt-4">
      <div className="flex w-[104px] shrink-0 flex-col items-center gap-1.5">
        {ticketAccess && role !== "platform_admin" && (
          <>
            <Link
              href="/tickets/nouveau"
              aria-label="Nouveau ticket"
              className="mb-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-accent shadow-[0_0_0_4px_#163545]"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </Link>
            <div className="mb-2 text-[10px] font-bold text-white">Nouveau ticket</div>
          </>
        )}

        {role === "docteur" && (
          <>
            <Link
              href="/ordonnances"
              aria-label="Nouvelle ordonnance"
              className="mb-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-accent shadow-[0_0_0_4px_#163545]"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </Link>
            <div className="mb-2 w-full text-center text-[10px] font-bold leading-tight text-white">
              Nouvelle
              <br />
              ordonnance
            </div>
          </>
        )}
      </div>

      <nav className="mt-2 flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto">
        {groups.map((group) => {
          const active = group.items.some((item) => isNavItemActive(pathname, item.href));
          return (
            <Link
              key={group.key}
              href={group.items[0].href}
              aria-current={active ? "page" : undefined}
              className={`nv ${active ? "on" : ""}`}
            >
              <Icon name={group.icon} />
              {group.key === "dashboard" ? (
                <span className="text-center leading-tight">
                  Tableau
                  <br />
                  de bord
                </span>
              ) : (
                group.label
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 flex w-[96px] shrink-0 flex-col items-center justify-center gap-1.5">
        <Link
          href="/profil"
          aria-label="Profil"
          title={fullName || "Profil"}
          className="flex w-full flex-col items-center justify-center gap-1 rounded-[14px] px-1 py-2 text-nav transition-colors hover:bg-white/5 hover:text-white"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
          <span className="text-[10px] font-semibold leading-none">Profil</span>
        </Link>
        <LogoutButton compact />
      </div>
    </aside>
  );
}
