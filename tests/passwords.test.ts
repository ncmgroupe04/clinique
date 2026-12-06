import { describe, expect, it } from "vitest";
import { describeAuthError, isEmailTaken } from "@/lib/auth-errors";
import { PASSWORD_HINT, strongPasswordSchema } from "@/lib/validations/password";
import { createUserSchema, resetPasswordSchema } from "@/lib/validations/users";

const strong = "CliniqueAkram123!";

describe("politique de mot de passe", () => {
  it("accepte un mot de passe conforme aux règles Supabase", () => {
    expect(strongPasswordSchema.safeParse(strong).success).toBe(true);
  });

  it("refuse un mot de passe sans caractère spécial", () => {
    const result = strongPasswordSchema.safeParse("CliniqueAkram123");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toContain("Au moins un caractère spécial.");
    }
  });

  it("refuse un mot de passe sans majuscule", () => {
    expect(strongPasswordSchema.safeParse("cliniqueakram123!").success).toBe(false);
  });

  it("refuse un mot de passe trop court", () => {
    expect(strongPasswordSchema.safeParse("Akram123!").success).toBe(false);
  });

  it("applique les mêmes règles à la création d'utilisateur", () => {
    const base = { email: "caissier@exemple.com", full_name: "Awa Diop", role: "cashier" as const };
    expect(createUserSchema.safeParse({ ...base, password: "motdepasse1234" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...base, password: strong }).success).toBe(true);
  });

  it("applique les mêmes règles à la réinitialisation", () => {
    const userId = "c51ac196-f560-474a-b9aa-6dafd4fd56be";
    expect(resetPasswordSchema.safeParse({ user_id: userId, password: "motdepasse1234" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ user_id: userId, password: strong }).success).toBe(true);
  });
});

describe("messages d'erreur Supabase Auth", () => {
  it("explique une politique de mot de passe refusée", () => {
    const message = describeAuthError({
      code: "weak_password",
      status: 422,
      message: "Password should contain at least one character of each: ...",
    });
    expect(message).toBe(`Mot de passe trop faible : ${PASSWORD_HINT}`);
  });

  it("signale un mot de passe fuité", () => {
    expect(
      describeAuthError({
        code: "weak_password",
        status: 422,
        message: "Password is known to be weak and easy to guess, please pick a different one.",
      }),
    ).toContain("trop courant");
  });

  it("détecte une adresse déjà enregistrée", () => {
    const error = {
      code: "email_exists",
      status: 422,
      message: "A user with this email address has already been registered",
    };
    expect(isEmailTaken(error)).toBe(true);
    expect(describeAuthError(error)).toBe(
      "Cette adresse e-mail est déjà utilisée par un compte existant.",
    );
  });

  it("gère le limiteur de tentatives", () => {
    expect(describeAuthError({ status: 429, message: "email rate limit exceeded" })).toBe(
      "Trop de tentatives. Réessayez dans une minute.",
    );
  });

  it("laisse l'appelant décider pour une erreur inconnue", () => {
    expect(describeAuthError({ code: "unexpected_failure", message: "boom" })).toBeNull();
    expect(describeAuthError(null)).toBeNull();
  });
});
