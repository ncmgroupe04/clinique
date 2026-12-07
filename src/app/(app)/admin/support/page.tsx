import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import SupportClient from "./support-client";
import { getSupportEmail } from "@/lib/platform-settings";

export type TicketRow = {
  id: string;
  structure_id: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
  structure_name: string;
};

export default async function SupportPage() {
  await connection();
  const user = await requireRole("platform_admin");
  const supabase = createServiceClient();
  const { data: tickets } = await supabase
    .from("support_tickets")
    .select("id, structure_id, subject, message, status, priority, created_at, updated_at, assigned_to, category, tags, sla_due_at, first_response_at, resolved_at, escalated_at, merged_into_id, satisfaction")
    .order("created_at", { ascending: false });
  const { data: structures } = await supabase.from("structures").select("id, name");
  const { data: messages } = await supabase
    .from("support_messages")
    .select("id, ticket_id, body, created_at, kind, author_id, attachments")
    .order("created_at", { ascending: true });
  const { data: assigneeRows } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "platform_admin")
    .eq("active", true)
    .order("full_name");
  const names = new Map((structures ?? []).map((s) => [s.id, s.name]));
  const rows: TicketRow[] = (tickets ?? []).map((t) => ({ ...t, structure_name: names.get(t.structure_id) ?? "—" }));

  const supportEmail = await getSupportEmail();
  const { data: templates } = await supabase.from("support_templates").select("id, title, body, category").eq("active", true).order("title");

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Support" subtitle="Demandes d'assistance des structures et réponses." />
      <SupportClient
        tickets={rows}
        messages={(messages ?? []) as { id: string; ticket_id: string; body: string; created_at: string; kind?: string; author_id?: string; attachments?: { name: string; url: string }[] }[]}
        supportEmail={supportEmail}
        assignees={(assigneeRows ?? []).map((a) => ({ id: a.id as string, name: (a.full_name as string | null) ?? (a.id as string) }))}
        templates={(templates ?? []) as { id: string; title: string; body: string; category?: string | null }[]}
        currentUserId={user.id}
        currentUserRole={user.role}
      />
    </div>
  );
}
