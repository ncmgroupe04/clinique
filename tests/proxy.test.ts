import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { updateSession } = vi.hoisted(() => ({ updateSession: vi.fn() }));

vi.mock("@/lib/supabase/proxy", () => ({ updateSession }));

import { proxy } from "@/proxy";

function request(path: string) {
  return new NextRequest(new URL(path, "https://ticketordonnance.vercel.app"));
}

describe("proxy", () => {
  beforeEach(() => {
    updateSession.mockReset();
  });

  test("laisse télécharger les fichiers de l'agent à un utilisateur connecté", async () => {
    updateSession.mockResolvedValue({ user: { id: "user-1" } });

    for (const file of ["print-agent.ps1", "start-print-agent.cmd", "LISEZ-MOI.txt"]) {
      const response = await proxy(request(`/agent/${file}`));

      // Aucune redirection : sinon le navigateur enregistre la page HTML de
      // /tableau sous le nom du fichier demandé.
      expect(response.headers.get("location")).toBeNull();
      expect(response.status).toBe(200);
    }
  });

  test("redirige encore les pages publiques vers le tableau de bord", async () => {
    updateSession.mockResolvedValue({ user: { id: "user-1" } });

    const response = await proxy(request("/connexion"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/tableau");
  });

  test("renvoie du JSON 401 pour une API sans session", async () => {
    updateSession.mockResolvedValue({ user: null });

    const response = await proxy(request("/api/tickets"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Session expirée. Reconnectez-vous." });
  });
});
