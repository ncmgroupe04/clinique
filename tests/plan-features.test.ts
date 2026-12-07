import { describe, expect, it } from "vitest";
import { planIncludesFeature } from "../src/lib/plan-features";

describe("planIncludesFeature", () => {
  it("autorise tout quand aucune formule ne limite", () => {
    expect(planIncludesFeature(null, "agenda")).toBe(true);
    expect(planIncludesFeature(undefined, "patients")).toBe(true);
  });

  it("autorise uniquement les fonctionnalités listées", () => {
    expect(planIncludesFeature(["tickets", "patients"], "patients")).toBe(true);
    expect(planIncludesFeature(["tickets", "patients"], "agenda")).toBe(false);
  });

  it("n'autorise rien avec une liste vide", () => {
    expect(planIncludesFeature([], "tickets")).toBe(false);
  });
});
