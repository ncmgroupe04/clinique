export type CashierRole = "platform_admin" | "structure_admin" | "cashier" | "docteur";

/**
 * Modules désactivés pour les caissiers. Code conservé ; réactivation en retirant l'entrée.
 * Tarifs soins / tickets activés par structure pour le caissier.
 */
export const CASHIER_DISABLED_MODULES = [
  "/patients",
  "/agenda",
  "/support",
  "/abonnement",
] as const;

export type CashierTarifsAccess = {
  soins: boolean;
  tickets: boolean;
};

const disabledCashierHrefs = new Set<string>(CASHIER_DISABLED_MODULES);
const NO_CASHIER_TARIFS: CashierTarifsAccess = { soins: false, tickets: false };

export function filterCashierItems<T extends { href: string }>(
  role: CashierRole,
  items: T[],
  tarifs: CashierTarifsAccess = NO_CASHIER_TARIFS,
): T[] {
  if (role !== "cashier") return items;
  return items.filter((item) => {
    if (item.href === "/soins") return tarifs.soins;
    if (item.href === "/tarifs") return tarifs.tickets;
    return !disabledCashierHrefs.has(item.href);
  });
}

export function isCashierModuleDisabled(role: CashierRole, href: string): boolean {
  return role === "cashier" && disabledCashierHrefs.has(href);
}
