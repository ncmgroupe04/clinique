import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

const publicPaths = ["/connexion", "/inscription", "/mot-de-passe-modifier", "/mfa-inscription", "/cgu", "/confidentialite", "/cookies", "/formules", "/agent"];

export async function proxy(request: NextRequest) {
  // Wave appelle son webhook sans en-tête Origin : il est authentifié par HMAC.
  const isWaveWebhook = request.nextUrl.pathname === "/api/wave/webhook";
  // L'agent d'impression est un fichier à télécharger, pas une page. Sans
  // cette exception, un utilisateur connecté qui clique sur « Télécharger
  // l'agent » est redirigé vers /tableau : le navigateur enregistre alors la
  // page HTML du tableau de bord sous le nom print-agent.ps1.
  const isAgentAsset = request.nextUrl.pathname.startsWith("/agent/");
  // Protection CSRF : toute mutation d'API doit déclarer une origine locale.
  const origin = request.headers.get("origin");
  if (
    !isWaveWebhook &&
    request.method !== "GET" &&
    request.nextUrl.pathname.startsWith("/api") &&
    origin !== request.nextUrl.origin
  ) {
    return NextResponse.json({ error: "Origine refusée." }, { status: 403 });
  }

  const response = NextResponse.next({ request });
  const { user } = await updateSession(request, response);

  const isPublic = isWaveWebhook || publicPaths.some((p) =>
    request.nextUrl.pathname === p || request.nextUrl.pathname.startsWith(`${p}/`),
  );

  if (!isPublic && !user) {
    // Les appels API doivent recevoir une vraie erreur JSON : une redirection
    // vers /connexion renvoie du HTML en 200 et fait croire au client que
    // l'opération a réussi.
    if (request.nextUrl.pathname.startsWith("/api")) {
      return NextResponse.json(
        { error: "Session expirée. Reconnectez-vous." },
        { status: 401 },
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    return NextResponse.redirect(url);
  }
  // La page d'inscription MFA doit rester accessible à un utilisateur connecté
  // mais pas encore au niveau AAL2 (sinon boucle de redirection).
  const isMfaEnrollment = request.nextUrl.pathname === "/mfa-inscription";
  if (isPublic && !isWaveWebhook && user && !isMfaEnrollment && !isAgentAsset) {
    const url = request.nextUrl.clone();
    url.pathname = "/tableau";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};