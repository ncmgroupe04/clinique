import { filterCashierItems, type CashierTarifsAccess } from "@/lib/cashier-access";
import { planIncludesFeature } from "@/lib/plan-features";

export type NavRole = "platform_admin" | "structure_admin" | "cashier" | "docteur";

export type NavIcon =
  | "ticket"
  | "history"
  | "tag"
  | "users"
  | "settings"
  | "admin"
  | "care"
  | "invoice"
  | "dashboard"
  | "ordonnance"
  | "subscription"
  | "journal"
  | "wallet"
  | "calendar"
  | "bell"
  | "printer";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Module non inclus dans la formule : visible avec un cadenas. */
  locked?: boolean;
  /** Item accessible mais masqué de la barre horizontale (ex. racine d'un groupe). */
  barHidden?: boolean;
};

export type NavGroup = {
  key: string;
  label: string;
  icon: NavIcon;
  items: NavItem[];
};

/**
 * Construit l'arborescence de navigation d'un rôle.
 * Les groupes sont les entrées du sidebar ; leurs items alimentent la barre
 * horizontale du module actif (le tiroir n'existe plus).
 */
export function buildNavigationGroups({
  role,
  cashierTarifs = { soins: false, tickets: false },
  planFeatures = null,
}: {
  role: NavRole;
  cashierTarifs?: CashierTarifsAccess;
  /** null = aucune restriction de formule. */
  planFeatures?: string[] | null;
}): NavGroup[] {
  const ticketAccess = role === "structure_admin" || role === "cashier" || role === "platform_admin";
  const adminAccess = role === "structure_admin" || role === "platform_admin";
  const hasFeature = (feature: string) => planIncludesFeature(planFeatures, feature);
  const groups: NavGroup[] = [];

  if (role === "platform_admin") {
    groups.push({
      key: "admin",
      label: "Admin",
      icon: "admin",
      items: [
        // Reste la cible du bouton Admin du sidebar, mais n'encombre plus la barre.
        { href: "/admin", label: "Tableau de bord", icon: "dashboard", barHidden: true },
        { href: "/admin/inscriptions", label: "Inscriptions", icon: "users" },
        { href: "/admin/formules", label: "Formules", icon: "tag" },
        { href: "/admin/users", label: "Utilisateurs", icon: "users" },
        { href: "/admin/usage", label: "Usage & quotas", icon: "dashboard" },
        { href: "/admin/support", label: "Support", icon: "users" },
        { href: "/admin/notifications", label: "Notifications", icon: "journal" },
        { href: "/admin/produit", label: "Produit", icon: "dashboard" },
        { href: "/admin/communications", label: "Communications", icon: "journal" },
        { href: "/admin/system", label: "Système", icon: "settings" },
        { href: "/admin/rgpd", label: "RGPD", icon: "users" },
        { href: "/admin/audit", label: "Audit avancé", icon: "journal" },
        { href: "/journal", label: "Journal", icon: "journal" },
      ],
    });
    // Rapports quitte la barre et devient une entrée du sidebar, sous Admin.
    groups.push({
      key: "rapports",
      label: "Rapports",
      icon: "dashboard",
      items: [{ href: "/admin/rapports", label: "Rapports", icon: "dashboard" }],
    });
    // Ces modules ont quitté la barre : on les restaure en accès direct dans le
    // sidebar pour qu'ils restent joignables.
    groups.push({
      key: "admin-dashboard",
      label: "Tableau de bord",
      icon: "dashboard",
      items: [{ href: "/admin", label: "Tableau de bord", icon: "dashboard" }],
    });
    groups.push({
      key: "admin-structures",
      label: "Structures",
      icon: "admin",
      items: [{ href: "/admin/structures", label: "Structures", icon: "admin" }],
    });
    groups.push({
      key: "admin-abonnements",
      label: "Abonnements",
      icon: "subscription",
      items: [{ href: "/admin/abonnements", label: "Abonnements", icon: "subscription" }],
    });
    groups.push({
      key: "admin-facturation",
      label: "Facturation",
      icon: "invoice",
      items: [{ href: "/admin/facturation", label: "Facturation", icon: "invoice" }],
    });
    groups.push({
      key: "admin-parametres",
      label: "Paramètres",
      icon: "settings",
      items: [{ href: "/admin/parametres", label: "Paramètres", icon: "settings" }],
    });
    return groups;
  }

  // Tableau de bord (entrée unique)
  groups.push({
    key: "dashboard",
    label: "Tableau de bord",
    icon: "dashboard",
    items: [{ href: "/tableau", label: "Tableau de bord", icon: "dashboard" }],
  });

  // Caisse
  const caisseItems: NavItem[] = [];
  if (ticketAccess) {
    caisseItems.push({ href: "/caisse", label: "Caisse du jour", icon: "wallet" });
    caisseItems.push({ href: "/tickets", label: "Tickets", icon: "ticket" });
    caisseItems.push({ href: "/tickets/historique", label: "Historique", icon: "history" });
    caisseItems.push({ href: "/factures", label: "Factures", icon: "invoice" });
    caisseItems.push({ href: "/depenses", label: "Dépenses", icon: "wallet" });
  }
  if (caisseItems.length) {
    groups.push({ key: "caisse", label: "Caisse", icon: "ticket", items: caisseItems });
  }

  // Clinique
  // Les historiques d'ordonnances et d'examens ne sont plus des modules :
  // ils vivent en onglets secondaires à l'intérieur de leur module.
  const cliniqueItems: NavItem[] = [];
  if (role === "structure_admin" || role === "docteur") {
    cliniqueItems.push({ href: "/ordonnances", label: "Ordonnances", icon: "ordonnance" });
    if (hasFeature("examens")) {
      cliniqueItems.push({ href: "/examens", label: "Examens", icon: "ordonnance" });
    } else {
      cliniqueItems.push({ href: "/examens", label: "Examens", icon: "ordonnance", locked: true });
    }
  }
  if (hasFeature("patients")) {
    cliniqueItems.push({ href: "/patients", label: "Patients", icon: "users" });
  } else {
    cliniqueItems.push({ href: "/patients", label: "Patients", icon: "users", locked: true });
  }
  if (hasFeature("agenda")) {
    cliniqueItems.push({ href: "/agenda", label: "Agenda", icon: "calendar" });
  } else {
    cliniqueItems.push({ href: "/agenda", label: "Agenda", icon: "calendar", locked: true });
  }
  if (hasFeature("documents")) {
    cliniqueItems.push({ href: "/documents", label: "Documents", icon: "journal" });
  } else {
    cliniqueItems.push({ href: "/documents", label: "Documents", icon: "journal", locked: true });
  }
  // Chez le caissier, les notifications passent dans l'en-tête.
  if (role !== "cashier") {
    cliniqueItems.push({ href: "/notifications", label: "Notifications", icon: "bell" });
  }
  cliniqueItems.push({ href: "/support", label: "Assistance", icon: "users" });
  // Tarifs caissier désactivés par défaut ; admin active séparément soins/tickets.
  if (role === "cashier") {
    cliniqueItems.push({ href: "/soins", label: "Tarifs soins", icon: "care" });
    cliniqueItems.push({ href: "/tarifs", label: "Tarifs tickets", icon: "tag" });
  }
  if (adminAccess) {
    cliniqueItems.push({ href: "/soins", label: "Tarifs soins", icon: "care" });
    cliniqueItems.push({ href: "/tarifs", label: "Tarifs tickets", icon: "tag" });
  }
  const visibleCliniqueItems = filterCashierItems(role, cliniqueItems, cashierTarifs);
  if (visibleCliniqueItems.length) {
    groups.push({ key: "clinique", label: "Clinique", icon: "care", items: visibleCliniqueItems });
  }

  // Administration
  if (adminAccess) {
    groups.push({
      key: "admin",
      label: "Admin",
      icon: "settings",
      items: [
        { href: "/utilisateurs", label: "Utilisateurs", icon: "users" },
        { href: "/rapports/caissiers", label: "Caisse par caissier", icon: "wallet" },
        { href: "/reglages", label: "Réglages", icon: "settings" },
        { href: "/abonnement", label: "Abonnement", icon: "subscription" },
        { href: "/journal", label: "Journal", icon: "journal" },
        { href: "/impression", label: "Config. impression", icon: "printer" },
      ],
    });
  }

  return groups;
}

/** Un item est actif sur sa page et ses sous-pages, avec quelques exceptions. */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/tickets") {
    return pathname === "/tickets" || (pathname.startsWith("/tickets/") && pathname !== "/tickets/historique");
  }
  // "/admin" est la racine de toutes les pages d'administration : une
  // correspondance par préfixe le rendrait actif sur chaque sous-page.
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(href + "/");
}

/** Groupe dont un item correspond à la page courante. */
export function findActiveGroup(groups: NavGroup[], pathname: string): NavGroup | null {
  return groups.find((group) => group.items.some((item) => isNavItemActive(pathname, item.href))) ?? null;
}
