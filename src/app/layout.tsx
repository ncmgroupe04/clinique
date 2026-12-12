import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { getPlatformName } from "@/lib/platform-settings";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

// Une serif éditoriale réservée aux grands titres : donne une identité
// immédiatement reconnaissable sans sacrifier la lisibilité de l'interface.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  axes: ["SOFT", "WONK"],
});

export async function generateMetadata(): Promise<Metadata> {
  const platformName = await getPlatformName();
  return {
    title: platformName,
    description: "Plateforme de tickets pour structures de santé",
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${dmSans.variable} ${fraunces.variable}`}>
      <body className="min-h-screen bg-[#EEF3F6] text-[#0B1F2A] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
