import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import CommunicationsClient, { type AnnouncementRow, type FeatureFlagRow, type StructureOption } from "./communications-client";
import { getPlatformSettingsMap, isFeatureEnabled } from "@/lib/platform-settings";

export default async function AdminCommunicationsPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");
  const supabase = createServiceClient();

  const [{ data: announcements }, { data: flags }, { data: structures }, settings] = await Promise.all([
    supabase.from("platform_announcements").select("id, title, body, audience, structure_id, active, starts_at, ends_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("platform_feature_flags").select("key, enabled, description, audience").order("key"),
    supabase.from("structures").select("id, name").order("name"),
    getPlatformSettingsMap(),
  ]);

  const maintenanceMode = await isFeatureEnabled("maintenance_mode", settings.get("maintenance_mode") === "true");

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Communications" subtitle="Annonces, broadcasts, feature flags, maintenance." />
      <CommunicationsClient
        announcements={(announcements ?? []) as AnnouncementRow[]}
        flags={(flags ?? []) as FeatureFlagRow[]}
        structures={(structures ?? []).map((s) => ({ id: s.id as string, name: s.name as string })) as StructureOption[]}
        maintenanceMode={maintenanceMode}
      />
    </div>
  );
}
