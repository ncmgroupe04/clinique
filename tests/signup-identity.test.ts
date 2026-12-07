import { describe, expect, it } from "vitest";
import {
  DUPLICATE_EMAIL_MESSAGE,
  isContactEmailConflict,
  normalizeEmail,
} from "../src/lib/signup-identity";

describe("identité e-mail d'inscription", () => {
  it("normalise la casse et les espaces", () => {
    expect(normalizeEmail("  Email@Gmail.COM ")).toBe("email@gmail.com");
  });

  it("reconnaît la violation d'unicité de contact_email", () => {
    expect(
      isContactEmailConflict({
        code: "23505",
        message: 'duplicate key value violates unique constraint "structures_contact_email_unique"',
        details: "Key (lower(contact_email))=(email@gmail.com) already exists.",
      }),
    ).toBe(true);
  });

  it("ignore les autres erreurs", () => {
    expect(isContactEmailConflict(null)).toBe(false);
    expect(isContactEmailConflict({ code: "23503", message: "foreign key" })).toBe(false);
    expect(isContactEmailConflict({ code: "23505", message: "duplicate key", details: "Key (name)=(x)" })).toBe(false);
  });

  it("expose un message unique pour l'utilisateur", () => {
    expect(DUPLICATE_EMAIL_MESSAGE).toContain("déjà enregistrée");
  });
});
