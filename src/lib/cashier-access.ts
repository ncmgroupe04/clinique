export type CashierRole = "platform_admin" | "structure_admin" | "cashier" | "docteur";

/**
 * Modules désactivés pour les caissiers. Code conservé ; réactivation en retirant l'entrée.
 * Tarifs laissés intacts pour l'instant.
 */
export const CASHIER_DISABLED_MODULES = [
  "/patients",
  "/agenda",
  "/support",
  "/abonnement",
] as const;

const disabledCashierHrefs = new Set<string>(CASHIER_DISABLED_MODULES);

export function filterCashierItems<T extends { href: string }>(role: CashierRole, items: T[]): T[] {
  if (role !== "cashier") return items;
  return items.filter((item) => !disabledCashierHrefs.has(item.href));
}

export function isCashierModuleDisabled(role: CashierRole, href: string): boolean {
  return role === "cashier" && disabledCashierHrefs.has(href);
}
