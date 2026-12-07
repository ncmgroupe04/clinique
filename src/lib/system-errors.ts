import { createServiceClient } from "@/lib/supabase/server";

const SENSITIVE_PATTERNS = [
  /password/i, /secret/i, /token/i, /authorization/i, /cookie/i, /api[_-]?key/i,
  /patient_name/i, /full_name/i, /email/i, /phone/i, /address/i,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
];

function clean(text: string, max: number): string {
  let output = text.slice(0, max);
  for (const pattern of SENSITIVE_PATTERNS) output = output.replace(pattern, "[redacted]");
  return output;
}

export async function recordSystemError(input: {
  message: string; stack?: string | null; route?: string | null; digest?: string | null; level?: "info" | "warning" | "error" | "fatal"; context?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = createServiceClient();
    await supabase.from("system_errors").insert({
      message: clean(input.message || "Unknown error", 2000),
      stack: input.stack ? clean(input.stack, 8000) : null,
      route: input.route ? clean(input.route, 500) : null,
      digest: input.digest ? clean(input.digest, 200) : null,
      level: input.level ?? "error",
      context: {},
    });
  } catch {
    // Ne jamais faire échouer le rendu parce que le log d'erreur échoue.
  }
}

export async function checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const supabase = createServiceClient();
    const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
    await supabase.from("api_rate_limit_events").insert({ key: clean(key, 200) });
    const { count } = await supabase
      .from("api_rate_limit_events")
      .select("id", { count: "exact", head: true })
      .eq("key", key)
      .gte("created_at", since);
    if ((count ?? 0) > limit) return false;
    // Nettoyage opportuniste borné.
    await supabase.from("api_rate_limit_events").delete().lt("created_at", new Date(Date.now() - 86_400_000).toISOString());
    return true;
  } catch {
    return false; // fail closed
  }
}
