import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// En développement, le navigateur doit pouvoir joindre le Supabase local et
// React a besoin de eval() pour ses outils de debug. Ces ajouts ne sont jamais
// envoyés en production.
const devConnect = isDev
  ? " http://127.0.0.1:54321 http://localhost:54321 http://127.0.0.1:9100"
  : " http://127.0.0.1:9100";
const devScript = isDev ? " 'unsafe-eval'" : "";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Les fichiers de l'agent sont des téléchargements, pas des pages :
        // on force l'enregistrement pour qu'un clic donne bien le .ps1/.cmd.
        source: "/agent/:path*",
        headers: [
          { key: "Content-Disposition", value: "attachment" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // microphone=(self) : seule la plateforme peut s'en servir, pour la
          // dictée des examens ; aucun site tiers embarqué n'y a accès.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; script-src 'self' 'unsafe-inline'${devScript}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co${devConnect}; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`,
          },
        ],
      },
    ];
  },
  devIndicators: false,
  cacheComponents: false,
  partialPrefetching: false,
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
