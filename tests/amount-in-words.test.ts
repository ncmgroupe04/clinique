import { describe, expect, it } from "vitest";
import {
  amountToFrenchWords,
  applyAmountInWords,
  numberToFrenchWords,
  splitAmountInWords,
} from "../src/lib/amount-in-words";

describe("numberToFrenchWords", () => {
  it("convertit les nombres simples", () => {
    expect(numberToFrenchWords(0)).toBe("zéro");
    expect(numberToFrenchWords(1)).toBe("un");
    expect(numberToFrenchWords(16)).toBe("seize");
    expect(numberToFrenchWords(21)).toBe("vingt et un");
    expect(numberToFrenchWords(33)).toBe("trente-trois");
    expect(numberToFrenchWords(71)).toBe("soixante et onze");
    expect(numberToFrenchWords(80)).toBe("quatre-vingts");
    expect(numberToFrenchWords(81)).toBe("quatre-vingt-un");
    expect(numberToFrenchWords(91)).toBe("quatre-vingt-onze");
    expect(numberToFrenchWords(99)).toBe("quatre-vingt-dix-neuf");
  });

  it("convertit les centaines", () => {
    expect(numberToFrenchWords(100)).toBe("cent");
    expect(numberToFrenchWords(101)).toBe("cent un");
    expect(numberToFrenchWords(200)).toBe("deux cents");
    expect(numberToFrenchWords(201)).toBe("deux cent un");
    expect(numberToFrenchWords(280)).toBe("deux cent quatre-vingts");
    expect(numberToFrenchWords(281)).toBe("deux cent quatre-vingt-un");
  });

  it("convertit les milliers sans « un » et sans pluriel avant mille", () => {
    expect(numberToFrenchWords(1000)).toBe("mille");
    expect(numberToFrenchWords(2000)).toBe("deux mille");
    expect(numberToFrenchWords(80000)).toBe("quatre-vingt mille");
    expect(numberToFrenchWords(200000)).toBe("deux cent mille");
    expect(numberToFrenchWords(108000)).toBe("cent huit mille");
  });

  it("convertit les millions et milliards", () => {
    expect(numberToFrenchWords(1000000)).toBe("un million");
    expect(numberToFrenchWords(2000000)).toBe("deux millions");
    expect(numberToFrenchWords(1234567)).toBe(
      "un million deux cent trente-quatre mille cinq cent soixante-sept",
    );
    expect(numberToFrenchWords(1000000000)).toBe("un milliard");
  });
});

describe("amountToFrenchWords", () => {
  it("ajoute la devise au montant", () => {
    expect(amountToFrenchWords(108000)).toBe("cent huit mille francs CFA");
    expect(amountToFrenchWords(1)).toBe("un franc CFA");
    expect(amountToFrenchWords(0)).toBe("zéro franc CFA");
  });

  it("arrondit les centimes éventuels", () => {
    expect(amountToFrenchWords(2500.4)).toBe("deux mille cinq cents francs CFA");
  });
});

describe("applyAmountInWords", () => {
  it("ajoute le montant en lettres après « somme de : »", () => {
    expect(
      applyAmountInWords("Cette présente facture est arrêtée à la somme de :", 108000),
    ).toBe("Cette présente facture est arrêtée à la somme de : cent huit mille francs CFA");
  });

  it("ajoute le montant même sans les deux-points", () => {
    expect(applyAmountInWords("Arrêtée à la somme de", 50000)).toBe(
      "Arrêtée à la somme de cinquante mille francs CFA",
    );
  });

  it("remplace le jeton explicite", () => {
    expect(applyAmountInWords("Total en lettres : {{montant_en_lettres}}", 14000)).toBe(
      "Total en lettres : quatorze mille francs CFA",
    );
  });

  it("ne modifie pas une ligne sans consigne", () => {
    expect(applyAmountInWords("Merci de votre confiance", 108000)).toBe(
      "Merci de votre confiance",
    );
  });

  it("ne double pas le montant déjà présent", () => {
    const line = "Cette présente facture est arrêtée à la somme de : cent huit mille francs CFA";
    expect(applyAmountInWords(line, 108000)).toBe(line);
  });

  it("reste linéaire / sans ReDoS sur entrées longues", () => {
    const evil1 = `somme de${" ".repeat(50_000)}x`;
    const evil2 = `{{${" ".repeat(50_000)}x`;
    const started = Date.now();
    expect(applyAmountInWords(evil1, 108000)).toBe(evil1);
    expect(applyAmountInWords(evil2, 108000)).toBe(evil2);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("splitAmountInWords", () => {
  it("sépare le texte et le montant en lettres", () => {
    expect(splitAmountInWords("Cette présente facture est arrêtée à la somme de :", 108000)).toEqual({
      before: "Cette présente facture est arrêtée à la somme de :",
      amountText: "cent huit mille francs CFA",
      after: "",
    });
  });

  it("gère un jeton au milieu d'une phrase", () => {
    expect(splitAmountInWords("Total : {{montant_en_lettres}} TTC", 14000)).toEqual({
      before: "Total : ",
      amountText: "quatorze mille francs CFA",
      after: " TTC",
    });
  });

  it("ne retourne aucun montant si la ligne n'est pas une mention", () => {
    expect(splitAmountInWords("Merci de votre confiance", 108000)).toEqual({
      before: "Merci de votre confiance",
      amountText: null,
      after: "",
    });
  });
});
