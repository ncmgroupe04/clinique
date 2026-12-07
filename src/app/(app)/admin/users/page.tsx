import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser, type Role } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import AdminUsersClient, { type AdminUserRow, type StructureOption } from "./users-client";

export default async function AdminUsersPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");

  const supabase = createServiceClient();
  const [{ data: profiles }, { data: structures }, authUsers] = await Promise.all([
    supabase.from("profiles").select("id, structure_id, role, full_name, active, created_at").order("created_at", { ascending: true }),
    supabase.from("structures").select("id, name").order("name"),
    supabase.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const structureNames = new Map((structures ?? []).map((s) => [s.id as string, s.name as string]));
  const authMap = new Map((authUsers.data?.users ?? []).map((u) => [u.id, u]));

  const rows: AdminUserRow[] = (profiles ?? []).map((p) => {
    const id = p.id as string;
    const auth = authMap.get(id);
    const structureId = p.structure_id as string | null;
    return {
      id,
      email: auth?.email ?? "",
      fullName: p.full_name as string | null,
      role: p.role as Role,
      structureId,
      structureName: structureId ? structureNames.get(structureId) ?? null : null,
      active: Boolean(p.active),
      createdAt: p.created_at as string,
      lastSignInAt: auth?.last_sign_in_at ?? null,
    };
  });

  const options: StructureOption[] = (structures ?? []).map((s) => ({ id: s.id as string, name: s.name as string }));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Utilisateurs" subtitle="Comptes, rôles, structures, statuts, sécurité et accès." />
      <AdminUsersClient users={rows} structures={options} currentUserId={user.id} />
    </div>
  );
}
