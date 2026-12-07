import { createServiceClient } from "@/lib/supabase/server";
import { headers } from "next/headers";

export type AuditEntry = {
  structureId?: string | null;
  userId?: string | null;
  action: string;
  details?: Record<string, unknown>;
  ticketId?: string | null;
};

const FORBIDDEN_KEY = /password|secret|token|authorization|cookie|api_key|email|full_name|patient_name|patient_age/i;

/**
 * Écrit une ligne dans le journal d'audit. Les champs sensibles sont retirés
 * avant insertion : aucun mot de passe, token ou secret ne doit être tracé.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  const details: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entry.details ?? {})) {
    if (FORBIDDEN_KEY.test(key)) continue;
    details[key] = value;
  }

  try {
    const requestHeaders = await headers();
    const ipAddress =
      requestHeaders.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
      requestHeaders.get("x-real-ip") ??
      requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const userAgent = requestHeaders.get("user-agent");
    if (ipAddress && details.ip_address === undefined) details.ip_address = ipAddress.slice(0, 120);
    if (userAgent && details.user_agent === undefined) details.user_agent = userAgent.slice(0, 300);
  } catch {
    // Contexte hors requête (job, test, trigger) : pas d'IP / user-agent.
  }

  const supabase = createServiceClient();
  const { error } = await supabase.from("audit_log").insert({
    structure_id: entry.structureId ?? null,
    user_id: entry.userId ?? null,
    action: entry.action,
    ticket_id: entry.ticketId ?? null,
    details,
  });
  // Ne jamais faire échouer le métier sur l'audit, mais rendre la perte
  // visible sans journaliser les données insérées ni les erreurs brutes.
  if (error) {
    console.error("[audit] insertion impossible", { action: entry.action, code: error.code ?? "unknown" });
  }
}
