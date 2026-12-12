"use client";

import { logout } from "@/app/actions/auth";
import ConfirmActionButton from "./confirm-action-button";

/**
 * `compact` : bouton icône seule, utilisé en bas du sidebar étroit.
 * Sinon : bouton complet avec le libellé « Déconnexion ».
 */
export default function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <ConfirmActionButton
      label="Déconnexion"
      confirmTitle="Se déconnecter ?"
      confirmMessage="Vous allez quitter votre session. Vous devrez vous reconnecter pour continuer."
      confirmLabel="Confirmer la déconnexion"
      formAction={logout}
      buttonClassName={
        compact
          ? "flex w-full flex-col items-center justify-center gap-1 rounded-[12px] bg-accent px-1 py-2.5 text-white transition-colors hover:bg-danger"
          : "nv nv-logout"
      }
    >
      <svg
        className={compact ? undefined : "logout-icon"}
        width={compact ? 20 : 28}
        height={compact ? 20 : 28}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" />
        <path d="M10 8l-4 4 4 4M6 12h9" />
      </svg>
      {compact ? (
        <span className="text-[10px] font-bold leading-none">Déconnexion</span>
      ) : (
        <span className="logout-label">Déconnexion</span>
      )}
    </ConfirmActionButton>
  );
}
