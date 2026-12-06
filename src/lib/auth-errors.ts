import { PASSWORD_HINT } from "@/lib/validations/password";

/**
 * Forme minimale d'une erreur Supabase Auth. On évite d'importer le type
 * `AuthError` pour que ce module reste testable sans client Supabase.
 */
export type AuthFailure = {
  code?: string | null;
  message?: string | null;
  status?: number | null;
};

const text = (value: string | null | undefined) => (value ?? "").toLowerCase();

/** Vrai si Supabase indique que l'adresse e-mail est déjà enregistrée. */
export function isEmailTaken(error: AuthFailure): boolean {
  const code = text(error.code);
  const message = text(error.message);
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    message.includes("already been registered") ||
    message.includes("already registered")
  );
}

/**
 * Traduit les erreurs Supabase Auth en messages compréhensibles.
 * Retourne `null` quand l'erreur n'est pas reconnue : l'appelant garde alors
 * son message générique.
 */
export function describeAuthError(error: AuthFailure | null | undefined): string | null {
  if (!error) return null;
  const code = text(error.code);
  const message = text(error.message);

  if (
    code === "weak_password" ||
    message.includes("weak password") ||
    message.includes("password should contain")
  ) {
    if (
      message.includes("known to be weak") ||
      message.includes("pwned") ||
      message.includes("easy to guess") ||
      message.includes("data breach")
    ) {
      return "Ce mot de passe est trop courant ou a déjà fuité. Choisissez-en un autre.";
    }
    return `Mot de passe trop faible : ${PASSWORD_HINT}`;
  }

  if (isEmailTaken(error)) {
    return "Cette adresse e-mail est déjà utilisée par un compte existant.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    error.status === 429 ||
    message.includes("rate limit")
  ) {
    return "Trop de tentatives. Réessayez dans une minute.";
  }

  if (
    code === "email_address_invalid" ||
    code === "validation_failed" ||
    message.includes("invalid email") ||
    message.includes("unable to validate email")
  ) {
    return "Adresse e-mail invalide.";
  }

  if (code === "signup_disabled") {
    return "Les inscriptions sont momentanément fermées. Contactez le support.";
  }

  if (code === "user_not_found") {
    return "Compte introuvable.";
  }

  return null;
}
