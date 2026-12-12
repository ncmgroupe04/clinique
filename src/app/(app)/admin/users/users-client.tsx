"use client";

import { useActionState, useState } from "react";
import {
  createPlatformUser,
  deletePlatformUser,
  resetPlatformUserPassword,
  revokePlatformUserSessions,
  setPlatformUserActive,
  setPlatformUserRole,
  setPlatformUserStructure,
} from "@/app/actions/admin-users";
import type { Role } from "@/lib/auth";
import SelectField from "@/components/select-field";

export type AdminUserRow = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  structureId: string | null;
  structureName: string | null;
  active: boolean;
  createdAt: string;
  lastSignInAt: string | null;
};

export type StructureOption = { id: string; name: string };

const ROLE_LABELS: Record<Role, string> = {
  platform_admin: "Super Admin",
  structure_admin: "Admin structure",
  cashier: "Caissier",
  docteur: "Docteur",
};

const ROLES = Object.keys(ROLE_LABELS) as Role[];

export default function AdminUsersClient({
  users,
  structures,
  currentUserId,
}: {
  users: AdminUserRow[];
  structures: StructureOption[];
  currentUserId: string;
}) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [structureFilter, setStructureFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createState, createAction, createPending] = useActionState(
    async (_prev: { message?: string; success?: boolean } | undefined, formData: FormData) => createPlatformUser(formData),
    undefined,
  );

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (q && ![u.email, u.fullName, u.structureName, u.role].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) return false;
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (structureFilter !== "all") {
      if (structureFilter === "none") {
        if (u.structureId !== null) return false;
      } else if (u.structureId !== structureFilter) return false;
    }
    if (statusFilter === "active" && !u.active) return false;
    if (statusFilter === "inactive" && u.active) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <section className="card">
        <h2 className="text-lg font-extrabold">Créer un compte</h2>
        <form action={createAction} className="mt-3 grid gap-2 sm:grid-cols-2">
          <input name="email" type="email" required className="input" placeholder="E-mail" />
          <input name="password" type="password" required minLength={12} className="input" placeholder="Mot de passe (12 caractères)" />
          <input name="full_name" className="input" maxLength={200} placeholder="Nom complet" />
          <SelectField
            name="role"
            options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            defaultValue="structure_admin"
          />
          <SelectField
            name="structure_id"
            options={[
              { value: "", label: "Aucune structure" },
              ...structures.map((s) => ({ value: s.id, label: s.name })),
            ]}
            defaultValue=""
          />
          <button type="submit" disabled={createPending} className="go" style={{ height: 52, borderRadius: 14 }}>{createPending ? "Création…" : "Créer"}</button>
          {createState?.message && <p className="text-sm text-danger sm:col-span-2">{createState.message}</p>}
          {createState?.success && <p className="text-sm text-accent sm:col-span-2">Compte créé.</p>}
        </form>
      </section>

      <section className="card">
        <div className="mb-3 grid gap-2 sm:grid-cols-4">
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input" placeholder="Rechercher…" />
          <SelectField
            value={roleFilter}
            onChange={(value) => setRoleFilter(value)}
            options={[
              { value: "all", label: "Tous les rôles" },
              ...ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
            ]}
          />
          <SelectField
            value={structureFilter}
            onChange={(value) => setStructureFilter(value)}
            options={[
              { value: "all", label: "Toutes les structures" },
              { value: "none", label: "Aucune structure" },
              ...structures.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
          <SelectField
            value={statusFilter}
            onChange={(value) => setStatusFilter(value)}
            options={[
              { value: "all", label: "Tous les statuts" },
              { value: "active", label: "Actifs" },
              { value: "inactive", label: "Inactifs" },
            ]}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr className="border-b border-border">
                <th className="py-2 pr-3 text-left">Utilisateur</th>
                <th className="py-2 pr-3 text-left">Rôle</th>
                <th className="py-2 pr-3 text-left">Structure</th>
                <th className="py-2 pr-3 text-left">Statut</th>
                <th className="py-2 pr-3 text-left">Dernière connexion</th>
                <th className="py-2 pr-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0 align-top">
                  <td className="py-3 pr-3">
                    <p className="font-bold">{u.fullName || "—"}</p>
                    <p className="text-xs text-muted">{u.email}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <form action={setPlatformUserRole} className="flex gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <SelectField
                        name="role"
                        options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                        defaultValue={u.role}
                        style={{ width: 145 }}
                      />
                      <button type="submit" className="btn-secondary" style={{ height: 36, padding: "0 8px", fontSize: 11 }}>OK</button>
                    </form>
                  </td>
                  <td className="py-3 pr-3">
                    <form action={setPlatformUserStructure} className="flex gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <SelectField
                        name="structure_id"
                        options={[
                          { value: "", label: "Aucune" },
                          ...structures.map((s) => ({ value: s.id, label: s.name })),
                        ]}
                        defaultValue={u.structureId ?? ""}
                        style={{ width: 160 }}
                      />
                      <button type="submit" className="btn-secondary" style={{ height: 36, padding: "0 8px", fontSize: 11 }}>OK</button>
                    </form>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`cd ${u.active ? "" : "off"}`}>{u.active ? "Actif" : "Inactif"}</span>
                  </td>
                  <td className="py-3 pr-3 text-xs">{u.lastSignInAt ? new Date(u.lastSignInAt).toLocaleString("fr-FR") : "—"}</td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      <form action={setPlatformUserActive}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="active" value={String(!u.active)} />
                        <button type="submit" disabled={u.id === currentUserId} className="btn-secondary" style={{ height: 32, padding: "0 8px", fontSize: 11 }}>
                          {u.active ? "Désactiver" : "Réactiver"}
                        </button>
                      </form>
                      <form action={async (formData: FormData) => { await resetPlatformUserPassword(formData); }}>
                        <input type="hidden" name="id" value={u.id} />
                        <button type="submit" className="btn-secondary" style={{ height: 32, padding: "0 8px", fontSize: 11 }}>Reset MDP</button>
                      </form>
                      <form action={revokePlatformUserSessions}>
                        <input type="hidden" name="id" value={u.id} />
                        <button type="submit" className="btn-secondary" style={{ height: 32, padding: "0 8px", fontSize: 11 }}>Révoquer</button>
                      </form>
                      <form action={async (formData: FormData) => { await deletePlatformUser(formData); }}>
                        <input type="hidden" name="id" value={u.id} />
                        <button type="submit" disabled={u.id === currentUserId} className="btn-danger-solid" style={{ height: 32, padding: "0 8px", fontSize: 11, width: "auto", borderRadius: 10 }}>Supprimer</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan={6} className="py-8 text-center text-muted">Aucun utilisateur.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
