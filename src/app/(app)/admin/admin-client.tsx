"use client";

import { useEffect, useState, useActionState, useTransition } from "react";
import {
  toggleStructureActive,
  updateSubscription,
  toggleSuspended,
  toggleRegistrationFee,
  deletePlan,
  updatePlan,
  updateStructurePlan,
} from "@/app/actions/admin";
import { PLAN_FEATURES } from "@/lib/plan-features";

type Structure = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
  plan: string | null;
  subscription_ends_at: string | null;
  suspended: boolean;
  registration_fee_paid: boolean;
  plan_id: string | null;
  contact_email: string | null;
  phone: string | null;
  address: string | null;
};

type SubscriptionPlan = {
  id: string;
  name: string;
  is_unlimited: boolean;
  max_cashiers: number;
  max_docteurs: number;
};

const STATUS_OPTIONS = [
  { value: "all", label: "Tous les statuts" },
  { value: "active", label: "Actifs" },
  { value: "suspended", label: "Suspendus" },
  { value: "expired", label: "Expirés" },
  { value: "deactivated", label: "Désactivés" },
];

export function DeletePlanButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    const fd = new FormData();
    fd.set("id", id);
    startTransition(async () => {
      await deletePlan(fd);
      setOpen(false);
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-danger-solid"
        style={{ height: 34, padding: "0 12px", borderRadius: 10, fontSize: 12, width: "auto" }}
      >
        Supprimer
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => setOpen(false)}
        >
          <div
            className="card w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-extrabold text-ink">Supprimer la formule ?</h3>
            <p className="mt-2 text-sm text-muted">
              Cette action est définitive. Les structures utilisant cette formule seront
              rattachées à une autre formule.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-secondary"
                style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={pending}
                className="btn-danger-solid"
                style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13, width: "auto" }}
                onClick={confirm}
              >
                {pending ? "…" : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminStructuresTable({
  structures,
  countMap,
  plans,
}: {
  structures: Structure[];
  countMap: Record<string, number>;
  plans: SubscriptionPlan[];
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Structure | null>(null);
  const PAGE_SIZE = 20;

  const now = new Date();
  const filtered = structures.filter((s) => {
    const q = query.trim().toLowerCase();
    if (q && !s.name.toLowerCase().includes(q)) return false;
    if (statusFilter === "all") return true;
    const endsAt = s.subscription_ends_at ? new Date(s.subscription_ends_at) : null;
    const expired = endsAt ? endsAt < now : false;
    const status = !s.active
      ? "deactivated"
      : s.suspended
        ? "suspended"
        : expired
          ? "expired"
          : "active";
    return status === statusFilter;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          placeholder="Rechercher une structure…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          className="input"
          style={{ height: 40, fontSize: 14 }}
        />
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="input appearance-none"
          style={{ height: 40, fontSize: 14, width: 200, paddingRight: 42 }}
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted sm:ml-auto">
          {filtered.length} / {structures.length} structure(s)
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted">Aucune structure correspondante.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-bold uppercase tracking-wide text-muted">
                <th className="py-2 pr-3">Structure</th>
                <th className="py-2 pr-3">Paiement</th>
                <th className="py-2 pr-3">Formule</th>
                <th className="py-2 pr-3">Échéance mensuelle</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2 pr-3">Tickets</th>
                <th className="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((s) => {
                const endsAt = s.subscription_ends_at ? new Date(s.subscription_ends_at) : null;
                const expired = endsAt ? endsAt < now : false;
                const status = !s.active
                  ? "Désactivée"
                  : s.suspended
                    ? "Suspendue"
                    : expired
                      ? "Expirée"
                      : "Active";
                const statusColor = !s.active || s.suspended || expired ? "text-danger" : "text-accent";

                return (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="py-3 pr-3 font-bold text-ink">{s.name}</td>
                    <td className="py-3 pr-3">
                      <form action={toggleRegistrationFee} className="inline">
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="paid" value={String(s.registration_fee_paid)} />
                        <button
                          type="submit"
                          className={s.registration_fee_paid ? "text-accent font-semibold" : "text-danger font-semibold"}
                        >
                          {s.registration_fee_paid ? "Payée" : "Non payée"}
                        </button>
                      </form>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <select
                          onChange={(e) => {
                            const fd = new FormData();
                            fd.set("structure_id", s.id);
                            fd.set("plan_id", e.target.value);
                            updateStructurePlan(fd);
                          }}
                          className="input appearance-none rounded-md bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-transparent"
                        >
                          <option value="">Aucune formule</option>
                          {(plans ?? []).map((p) => (
                            <option
                              key={p.id}
                              value={p.id}
                              selected={p.id === s.plan_id}
                            >
                              {p.name}{p.is_unlimited ? " (illimité)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      {endsAt ? (
                        <span className={expired ? "font-semibold text-danger" : ""}>
                          {endsAt.toLocaleDateString("fr-FR")}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className={`py-3 pr-3 font-semibold ${statusColor}`}>{status}</td>
                    <td className="py-3 pr-3">{countMap[s.id] ?? 0}</td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelected(s)}
                          className="btn-secondary"
                          style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12 }}
                        >
                          Voir détails
                        </button>
                        <form action={updateSubscription} className="inline-flex items-center gap-1">
                          <input type="hidden" name="id" value={s.id} />
                          <label className="flex items-center gap-1 text-[11px] text-muted" title="Cochez après avoir vérifié le paiement dans le portail Wave">
                            <input type="checkbox" name="wave_verified" value="true" required className="h-3.5 w-3.5 accent-accent" />
                            Vérifié Wave
                          </label>
                          <button
                            type="submit"
                            className="go"
                            style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12, width: "auto" }}
                          >
                            Valider
                          </button>
                        </form>
                        <form action={toggleSuspended} className="inline">
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="suspended" value={String(s.suspended)} />
                          <button
                            type="submit"
                            className="btn-secondary"
                            style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12 }}
                          >
                            {s.suspended ? "Réactiver" : "Suspendre"}
                          </button>
                        </form>
                        <form action={toggleStructureActive} className="inline">
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="active" value={String(s.active)} />
                          <button
                            type="submit"
                            className={s.active
                              ? "btn-warning-solid"
                              : "rounded-[10px] bg-[#DFF3EF] px-3 py-1.5 text-xs font-bold text-[#0B5F54] hover:bg-[#CDEBE4]"}
                            style={s.active ? { height: 32, padding: "0 14px", borderRadius: 10, fontSize: 12, width: "auto", background: "#dbeafe", color: "#1e40af" } : undefined}
                          >
                            {s.active ? "Désactiver" : "Réactiver structure"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {/* Pagination */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-muted">
            Page {safePage} sur {totalPages} · {filtered.length} résultat(s)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="btn-secondary"
              style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12 }}
            >
              Précédent
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === totalPages || Math.abs(n - safePage) <= 1)
              .map((n, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev && n - prev > 1;
                return (
                  <span key={n} className="flex items-center gap-1">
                    {showEllipsis && <span className="px-1 text-muted">…</span>}
                    <button
                      type="button"
                      onClick={() => setPage(n)}
                      className={n === safePage ? "go" : "btn-secondary"}
                      style={{ height: 32, width: 32, padding: 0, borderRadius: 10, fontSize: 12 }}
                    >
                      {n}
                    </button>
                  </span>
                );
              })}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="btn-secondary"
              style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12 }}
            >
              Suivant
            </button>
          </div>
        </div>
      )}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="card w-full max-w-md rounded-lg bg-white p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink">{selected.name}</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-muted hover:text-ink" aria-label="Fermer">
                ✕
              </button>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Statut</dt><dd className="font-semibold">{!selected.active ? "Désactivée" : selected.suspended ? "Suspendue" : "Active"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Formule</dt><dd>{selected.plan_id ? (plans.find((p) => p.id === selected.plan_id)?.name ?? "—") : "Aucune formule"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Échéance mensuelle</dt><dd>{selected.subscription_ends_at ? new Date(selected.subscription_ends_at).toLocaleDateString("fr-FR") : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Frais d&apos;inscription</dt><dd>{selected.registration_fee_paid ? "Payée" : "Non payée"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Tickets</dt><dd>{countMap[selected.id] ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">E-mail</dt><dd>{selected.contact_email ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Téléphone</dt><dd>{selected.phone ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Adresse</dt><dd className="text-right">{selected.address ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Créée le</dt><dd>{new Date(selected.created_at).toLocaleDateString("fr-FR")}</dd></div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

type PlanEdit = {
  id: string;
  name: string;
  monthly_price: number;
  registration_fee: number;
  trial_days: number;
  annual_discount_percent: number;
  duration_days: number;
  max_cashiers: number | null;
  max_docteurs: number | null;
  is_unlimited: boolean;
  is_public: boolean;
  max_documents_per_month: number | null;
  features: string[];
};

export function EditPlanButton({ plan }: { plan: PlanEdit }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updatePlan, {});
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (state?.success) setOpen(false);
  }, [state]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-edit-solid"
        style={{ height: 34, padding: "0 14px", borderRadius: 10, fontSize: 12, width: "auto", background: "#475569", color: "#fff" }}
      >
        Modifier
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => setOpen(false)}
        >
          <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">Modifier la formule</h3>
            <form action={action} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={plan.id} />
              <input name="name" defaultValue={plan.name} required className="input" style={{ height: 38, fontSize: 13 }} />
              <input name="monthly_price" type="number" min={0} defaultValue={plan.monthly_price} required className="input" style={{ height: 38, fontSize: 13 }} />
              <input name="registration_fee" type="number" min={0} defaultValue={plan.registration_fee} required className="input" style={{ height: 38, fontSize: 13 }} placeholder="Frais inscription" />
              <input name="trial_days" type="number" min={0} defaultValue={plan.trial_days} className="input" style={{ height: 38, fontSize: 13 }} placeholder="Jours essai" />
              <input name="annual_discount_percent" type="number" min={0} max={100} defaultValue={plan.annual_discount_percent} className="input" style={{ height: 38, fontSize: 13 }} placeholder="Remise annuelle %" />
              <input name="duration_days" type="number" min={1} defaultValue={plan.duration_days} className="input" style={{ height: 38, fontSize: 13 }} />
              <input name="max_cashiers" type="number" min={0} defaultValue={plan.max_cashiers ?? ""} placeholder="Nb caissiers" className="input" style={{ height: 38, fontSize: 13 }} />
              <input name="max_docteurs" type="number" min={0} defaultValue={plan.max_docteurs ?? ""} placeholder="Nb docteurs" className="input" style={{ height: 38, fontSize: 13 }} />
              <input name="max_documents_per_month" type="number" min={1} defaultValue={plan.max_documents_per_month ?? ""} placeholder="Documents / mois" className="input" style={{ height: 38, fontSize: 13 }} />
              <div className="sm:col-span-2 flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="is_unlimited" value="true" defaultChecked={plan.is_unlimited} className="accent-accent" /> Utilisateurs illimités</label>
                <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="is_public" value="true" defaultChecked={plan.is_public} className="accent-accent" /> Visible publiquement</label>
              </div>
              <div className="sm:col-span-2">
                <p className="lbl">Fonctionnalités incluses</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {PLAN_FEATURES.map((f) => (
                    <label key={f.value} className="flex items-center gap-1.5 text-xs text-ink">
                      <input type="checkbox" name="features" value={f.value} defaultChecked={plan.features.includes(f.value)} className="accent-accent" />
                      {f.label}
                    </label>
                  ))}
                </div>
              </div>
              {state?.message && <p className="text-sm text-danger sm:col-span-2">{state.message}</p>}
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-secondary" style={{ height: 38, borderRadius: 10, fontSize: 13 }}>Annuler</button>
                <button type="submit" disabled={pending} className="go" style={{ height: 38, padding: "0 16px", borderRadius: 10, fontSize: 13, width: "auto" }}>
                  {pending ? "…" : "Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
