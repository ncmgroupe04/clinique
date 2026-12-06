import * as z from "zod";

/** Règles affichées à l'utilisateur, alignées sur Supabase Auth. */
export const PASSWORD_HINT =
  "12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.";

/**
 * Politique de mot de passe imposée par Supabase Auth
 * (`password_requirements = "lower_upper_letters_digits_symbols"`).
 *
 * Sans ces règles côté formulaire, Supabase refuse la création du compte avec
 * `weak_password` et l'utilisateur ne voit qu'un message générique.
 */
export const strongPasswordSchema = z
  .string()
  .trim()
  .min(12, "Au moins 12 caractères.")
  .regex(/[A-Z]/, "Au moins une majuscule.")
  .regex(/[a-z]/, "Au moins une minuscule.")
  .regex(/[0-9]/, "Au moins un chiffre.")
  .regex(/[^A-Za-z0-9]/, "Au moins un caractère spécial.");
