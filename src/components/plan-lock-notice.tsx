import Link from "next/link";
import { PLAN_FEATURES } from "@/lib/plan-features";

/**
 * Avis affiché quand une fonctionnalité n'est pas incluse dans la formule de
 * la structure. Même logique partout : on explique la limite et on propose de
 * passer à une formule supérieure au lieu de renvoyer l'utilisateur sans rien
 * dire. Le contenu est volontairement calqué sur le message du carnet patient.
 */
export default function PlanLockNotice({
  feature,
  planName,
  role,
}: {
  /** Clé de la fonctionnalité (cf. PLAN_FEATURES). */
  feature: string;
  /** Nom de la formule actuelle, si connue. */
  planName: string | null;
  /** Rôle de l'utilisateur : seul un administrateur gère l'abonnement. */
  role: string;
}) {
  const label = PLAN_FEATURES.find((f) => f.value === feature)?.label ?? "Cette fonctionnalité";
  const formula = planName ? `votre formule ${planName}` : "votre formule actuelle";
  const canManageSubscription = role === "structure_admin";

  return (
    <div className="flex flex-1 items-start justify-center pt-4">
      <div className="card w-full max-w-xl text-center" style={{ padding: 32 }}>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent-light text-accent-text">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </span>
        <h1 className="mt-5 text-xl font-extrabold text-ink">
          « {label} » n&apos;est pas disponible avec {formula}
        </h1>
        <p className="mt-2 text-sm text-muted">
          Cette fonctionnalité fait partie des formules supérieures. Passez à Standard ou Pro pour en profiter.
        </p>
        {canManageSubscription ? (
          <Link
            href="/abonnement#changer-de-formule"
            className="go mt-6 inline-flex"
            style={{ height: 48, padding: "0 22px", borderRadius: 14, fontSize: 14, width: "auto" }}
          >
            Changer de formule
          </Link>
        ) : (
          <p className="mt-4 text-xs font-semibold text-muted">
            Demandez à l&apos;administrateur de votre structure de passer à une formule supérieure.
          </p>
        )}
        <p className="mt-4 text-[11px] font-semibold text-muted">
          Formule actuelle : {planName ?? "essai gratuit"} · Standard et Pro incluent cette fonctionnalité.
        </p>
      </div>
    </div>
  );
}
