/** Identité e-mail d'une structure : normalisation et détection des doublons. */

/**
 * Un e-mail désigne une seule structure. On compare toujours la forme
 * normalisée (minuscules, sans espaces) pour que `A@Mail.com` et
 * `a@mail.com` soient considérés comme la même adresse.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const DUPLICATE_EMAIL_MESSAGE =
  "Cette adresse e-mail est déjà enregistrée. Connectez-vous ou utilisez « Mot de passe oublié ».";

type PostgrestLikeError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
};

/**
 * Vrai si l'erreur PostgreSQL est la violation d'unicité de
 * `structures.contact_email` (code 23505), c'est-à-dire une inscription
 * avec une adresse déjà utilisée par une autre structure.
 */
export function isContactEmailConflict(error: PostgrestLikeError | null | undefined): boolean {
  if (!error || error.code !== "23505") return false;
  const text = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return text.includes("contact_email");
}
