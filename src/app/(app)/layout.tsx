import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import SidebarNav from "./sidebar-nav";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "./logout-button";
import { ensurePlatformNotifications } from "@/app/actions/platform";
import { LOCK_CHOICES } from "@/lib/lock-options";
import SessionLockProvider, { LockControls } from "@/components/session-lock";
import { isFeatureEnabled } from "@/lib/platform-settings";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const user = await requireUser();

  // Le caissier choisit son délai ; la valeur globale sert de repli.
  const settingsClient = createServiceClient();
  const [{ data: personalSetting }, { data: globalSetting }, { data: announcementRows }] = await Promise.all([
    settingsClient
      .from("platform_settings")
      .select("value")
      .eq("key", `lock_timeout_${user.id}`)
      .maybeSingle(),
    settingsClient
      .from("platform_settings")
      .select("value")
      .eq("key", "lock_timeout_minutes")
      .maybeSingle(),
    settingsClient
      .from("platform_announcements")
      .select("id, title, body, audience, structure_id, starts_at, ends_at, active")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const personal = Number(personalSetting?.value);
  const global = Number(globalSetting?.value);
  const timeoutMinutes = LOCK_CHOICES.includes(personal as (typeof LOCK_CHOICES)[number])
    ? personal
    : Number.isInteger(global) && global >= 1 && global <= 60
      ? global
      : 10;

  // Les admins peuvent reprendre avec le code MFA ou le mot de passe.
  // Les caissiers/docteurs n'ont pas de second facteur : mot de passe seulement.
  const authClient = await createClient();
  const { data: factors } = await authClient.auth.mfa.listFactors();
  const hasMfa = (factors?.totp ?? []).some((f) => f.status === "verified");

  let renewalAlert: string | null = null;
  let unreadNotifications = 0;
  let cashierTarifs = { soins: false, tickets: false };
  // null = aucune restriction de formule (essai, formule illimitée).
  let planFeatures: string[] | null = null;
  const maintenanceMode = await isFeatureEnabled("maintenance_mode", false);

  const nowMs = Date.now();
  const visibleAnnouncements = (announcementRows ?? []).filter((a) => {
    const startsAt = a.starts_at ? new Date(a.starts_at as string).getTime() : 0;
    const endsAt = a.ends_at ? new Date(a.ends_at as string).getTime() : Number.POSITIVE_INFINITY;
    if (startsAt > nowMs || endsAt <= nowMs) return false;
    const audience = (a.audience as string | null) ?? "all";
    if (audience !== "all" && audience !== user.role) return false;
    if (a.structure_id && a.structure_id !== user.structureId) return false;
    return true;
  });
  if (user.role === "platform_admin") {
    await ensurePlatformNotifications();
  }
  if (user.role === "platform_admin" || user.role === "cashier") {
    const notifClient = await createClient();
    const { count } = await notifClient
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("read", false);
    unreadNotifications = count ?? 0;
  }
  if (user.structureId) {
    const supabase = createServiceClient();
    const { data: structure } = await supabase
      .from("structures")
      .select("active, suspended, subscription_ends_at, plan_id, cashier_can_manage_tarifs_soins, cashier_can_manage_tarifs_tickets")
      .eq("id", user.structureId)
      .maybeSingle();
    const now = new Date();
    const expired = structure?.subscription_ends_at
      ? new Date(structure.subscription_ends_at) < now
      : false;
    if (!structure || !structure.active || structure.suspended || expired) {
      redirect("/suspendu");
    }
    cashierTarifs = {
      soins: structure?.cashier_can_manage_tarifs_soins === true,
      tickets: structure?.cashier_can_manage_tarifs_tickets === true,
    };
    if (structure?.plan_id) {
      const { data: plan } = await supabase
        .from("subscription_plans")
        .select("features, is_unlimited")
        .eq("id", structure.plan_id)
        .maybeSingle();
      planFeatures = plan?.is_unlimited
        ? null
        : Array.isArray(plan?.features)
          ? (plan.features as string[])
          : [];
    }
    if (structure?.subscription_ends_at && (user.role === "cashier" || user.role === "docteur")) {
      const days = Math.ceil(
        (new Date(structure.subscription_ends_at).getTime() - now.getTime()) / 86_400_000,
      );
      if (days <= 7) renewalAlert = days <= 0 ? "expired" : String(days);
    }
  }

  return (
    <SessionLockProvider
      timeoutMinutes={timeoutMinutes}
      hasMfa={hasMfa}
      enabled={user.role === "cashier"}
    >
    <div className="flex min-h-screen bg-bg print:min-h-0 print:bg-white">
      <SidebarNav role={user.role} cashierTarifs={cashierTarifs} planFeatures={planFeatures} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="print:hidden flex items-center justify-end gap-3 px-6 py-3 lg:px-10 lg:py-4">
          {(user.role === "platform_admin" || user.role === "cashier") && (
            <Link
              href={user.role === "cashier" ? "/notifications" : "/admin/notifications"}
              aria-label="Notifications"
              className="btn-secondary"
              style={{ height: 48, padding: "0 14px", borderRadius: 14, fontSize: 13, width: "auto" }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
              </svg>
              {unreadNotifications > 0 && (
                <span className="rounded-full bg-danger px-2 py-0.5 text-[11px] font-bold text-white">{unreadNotifications}</span>
              )}
            </Link>
          )}
          <Link
            href="/profil"
            className="btn-secondary"
            style={{ height: 48, padding: "0 16px", borderRadius: 14, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <span className="max-w-[160px] truncate">{user.fullName || "Profil"}</span>
          </Link>
          {user.role === "cashier" && <LockControls initialMinutes={timeoutMinutes} />}
          <LogoutButton />
        </header>
        <main className="flex min-w-0 flex-1 flex-col px-6 pb-6 lg:px-10 lg:pb-9 print:p-0">
          {!maintenanceMode || user.role === "platform_admin" ? visibleAnnouncements.map((a) => (
            <div key={a.id as string} className="mb-4 rounded-xl border border-accent-light bg-accent-light px-4 py-3 text-sm print:hidden">
              <p className="font-extrabold text-ink">{a.title as string}</p>
              {a.body && <p className="mt-1 text-muted">{a.body as string}</p>}
            </div>
          )) : null}
          {renewalAlert && (
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-danger">
              <span className="text-lg">⚠</span>
              <span>
                {renewalAlert === "expired"
                  ? "L'abonnement de la structure est expiré."
                  : `L'abonnement expire dans ${renewalAlert} jour(s).`}
              </span>
              <span>Prévenez l&apos;administrateur pour le renouveler.</span>
            </div>
          )}
          {maintenanceMode && user.role !== "platform_admin" ? (
            <div className="card mx-auto max-w-xl space-y-3 py-12 text-center">
              <h1 className="text-2xl font-extrabold">Maintenance</h1>
              <p className="text-sm text-muted">La plateforme est temporairement en maintenance. Réessayez plus tard.</p>
            </div>
          ) : children}
        </main>
      </div>
    </div>
    </SessionLockProvider>
  );
}
