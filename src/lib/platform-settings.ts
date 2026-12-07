import { createServiceClient } from "@/lib/supabase/server";

export async function getPlatformSetting(key: string, fallback = ""): Promise<string> {
  try {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from("platform_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    return typeof data?.value === "string" && data.value.trim() ? data.value : fallback;
  } catch {
    return fallback;
  }
}

export async function getPlatformName(): Promise<string> {
  return getPlatformSetting("platform_name", "Tickets de caisse");
}

export async function getSupportEmail(): Promise<string> {
  return getPlatformSetting("support_email", "support@exemple.sn");
}

export async function getCurrency(): Promise<string> {
  return getPlatformSetting("currency", "F CFA");
}

export async function getVatRate(): Promise<number> {
  const raw = await getPlatformSetting("vat_rate", "0");
  const value = Number(raw.replace(",", "."));
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

export async function getDefaultPlanId(): Promise<string> {
  return getPlatformSetting("default_plan", "");
}

export async function isFeatureEnabled(key: string, fallback = false): Promise<boolean> {
  try {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from("platform_feature_flags")
      .select("enabled")
      .eq("key", key)
      .maybeSingle();
    return typeof data?.enabled === "boolean" ? data.enabled : fallback;
  } catch {
    return fallback;
  }
}

export async function getPlatformSettingsMap(): Promise<Map<string, string>> {
  try {
    const supabase = createServiceClient();
    const { data } = await supabase.from("platform_settings").select("key,value");
    return new Map((data ?? []).map((s) => [s.key as string, s.value as string]));
  } catch {
    return new Map();
  }
}
