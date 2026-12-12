"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createCare, updateCare, toggleCare, deleteCare, type CareState } from "@/app/actions/cares";
import {
  createCareCategory,
  updateCareCategory,
  toggleCareCategory,
  deleteCareCategory,
  type CategoryState,
} from "@/app/actions/care-categories";
import ConfirmActionButton from "../confirm-action-button";
import SelectField from "@/components/select-field";

type Care = { id: string; name: string; price: number; active: boolean; unit: string; category: string; cotation?: string | null };
type Category = { id: string; name: string; slug: string; active: boolean };

const categoryLabel = (categories: Category[], slug: string) =>
  categories.find((c) => c.slug === slug)?.name ?? slug;

// Valeurs de repli pour le sélecteur : le soin est toujours enregistré côté
// serveur, ces catégories ne servent qu'à préremplir la liste déroulante
// lorsqu'une structure n'a encore aucune catégorie en base.
const DEFAULT_CATEGORIES: Category[] = [
  { id: "default-diagnostic", name: "Diagnostic", slug: "diagnostic", active: true },
  { id: "default-intervention", name: "Intervention", slug: "intervention", active: true },
  { id: "default-produit", name: "Produit", slug: "produit", active: true },
];

function fcfa(value: number): string {
  return `${value.toLocaleString("fr-FR")} F`;
}

export default function SoinsClient({
  cares,
  categories,
  autoFocus,
  canManage = true,
  canAddEdit = true,
}: {
  cares: Care[];
  categories: Category[];
  autoFocus?: boolean;
  canManage?: boolean;
  canAddEdit?: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [createState, createAction, createPending] = useActionState<CareState, FormData>(createCare, undefined);
  const [editState, editAction, editPending] = useActionState<CareState, FormData>(updateCare, undefined);
  const [catCreateState, catCreateAction, catCreatePending] = useActionState<CategoryState, FormData>(createCareCategory, undefined);
  const [catEditState, catEditAction, catEditPending] = useActionState<CategoryState, FormData>(updateCareCategory, undefined);
  const effectiveCategories = categories;
  const activeCategories = (() => {
    const source = categories.length ? categories : DEFAULT_CATEGORIES;
    const active = source.filter((c) => c.active);
    return active.length ? active : source;
  })();

  // Catégorie mémorisée entre deux ajouts : on garde la dernière pastille
  // cochée pour ne pas avoir à rouvrir une liste à chaque soin.
  const [createCategory, setCreateCategory] = useState(
    () =>
      activeCategories.find((cat) => cat.slug === "intervention")?.slug ??
      activeCategories[0]?.slug ??
      "intervention",
  );
  const selectedCategory = activeCategories.some((cat) => cat.slug === createCategory)
    ? createCategory
    : activeCategories[0]?.slug ?? createCategory;

  const cleanCares = (list: Care[]) =>
    list.filter((c) => c.name.trim().toLowerCase() !== "extraction");
  const effectiveCares = cleanCares(cares);

  // Accès rapide « Nouveau soin » depuis la facture : on ouvre directement la saisie.
  useEffect(() => {
    if (autoFocus) nameRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (editState?.success) setEditingId(null);
  }, [editState]);
  useEffect(() => {
    // Après un ajout réussi, on remet le curseur sur le nom pour enchaîner.
    if (createState?.success) nameRef.current?.focus();
  }, [createState]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (catEditState?.success) setEditingCategoryId(null);
  }, [catEditState]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="card flex min-w-0 flex-col gap-3">
        <h2 className="text-lg font-extrabold">Tarifs des soins</h2>
        {canAddEdit && (
          <div className="rounded-[18px] border-[1.5px] border-dashed border-accent bg-[#EEF8F6] p-[14px]">
            <h3 className="mb-2 text-sm font-extrabold text-ink">Ajouter un soin</h3>
            <form
              action={createAction}
              className="flex flex-col gap-2"
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label className="lbl" htmlFor="care-name">Nom du soin</label>
                  <input ref={nameRef} id="care-name" name="name" placeholder="Injection" required className="input" style={{ height: 44 }} />
                </div>
                <div>
                  <label className="lbl" htmlFor="care-price">Prix (F CFA)</label>
                  <input id="care-price" name="price" type="number" min={0} step={1} placeholder="1 000" required className="input" style={{ height: 44 }} />
                </div>
                <div>
                  <label className="lbl" htmlFor="care-unit">Comptage</label>
                  <SelectField
                    id="care-unit"
                    name="unit"
                    defaultValue="unité"
                    options={[
                      { value: "unité", label: "Unité" },
                      { value: "nuit", label: "Nuit" },
                      { value: "jour", label: "Jour" },
                      { value: "séance", label: "Séance" },
                    ]}
                  />
                </div>
                <div className="col-span-2">
                  <span className="lbl" id="care-category-label">Catégorie</span>
                  <div
                    role="radiogroup"
                    aria-labelledby="care-category-label"
                    className="flex flex-wrap gap-2"
                  >
                    {activeCategories.map((cat) => {
                      const selected = selectedCategory === cat.slug;
                      return (
                        <label
                          key={cat.id}
                          className="flex cursor-pointer items-center gap-1.5 rounded-[14px] border px-3 py-2 text-[13px] font-bold transition-colors focus-within:ring-2 focus-within:ring-accent/40"
                          style={{
                            borderColor: selected ? "#0b7a6b" : "#d5e0e6",
                            background: selected ? "#0b7a6b" : "#fff",
                            color: selected ? "#fff" : "#4b5f6b",
                            boxShadow: selected ? "0 2px 8px rgba(11,122,107,.18)" : "none",
                          }}
                        >
                          <input
                            type="radio"
                            name="category"
                            value={cat.slug}
                            checked={selected}
                            onChange={() => setCreateCategory(cat.slug)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className="flex h-4 w-4 items-center justify-center rounded-full border text-[10px] leading-none"
                            style={{
                              borderColor: selected ? "#fff" : "#b9c8d0",
                              background: selected ? "#fff" : "transparent",
                              color: "#0b7a6b",
                            }}
                          >
                            {selected ? "✓" : ""}
                          </span>
                          {cat.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="lbl" htmlFor="care-cotation">Cotation</label>
                  <input id="care-cotation" name="cotation" maxLength={50} placeholder="Ex. D5" className="input" style={{ height: 52 }} />
                </div>
              </div>
              <button type="submit" disabled={createPending} className="go" style={{ height: 52, width: "auto", padding: "0 20px", borderRadius: 12, fontSize: 14 }}>
                {createPending ? "Ajout…" : "Enregistrer"}
              </button>
            </form>
            {createState?.message && (
              <p className={createState.success ? "mt-2 text-sm text-accent" : "mt-2 text-sm text-danger"}>{createState.message}</p>
            )}
          </div>
        )}

        {effectiveCares.length === 0 ? (
          <p className="py-3 text-sm text-muted">Aucun soin pour le moment.</p>
        ) : (
          <div>
            {effectiveCares.map((c) => (
              <div key={c.id} className="ln flex-nowrap gap-1" style={{ paddingTop: 6, paddingBottom: 6 }}>
                {editingId === c.id ? (
                  <div className="flex w-full flex-col gap-3">
                    <form
                      action={editAction}
                      className="flex flex-wrap items-end gap-3"
                    >
                      <input type="hidden" name="id" value={c.id} />
                      <div className="min-w-[180px] flex-1">
                        <label className="lbl" htmlFor={`name-${c.id}`}>Nom du soin</label>
                        <input id={`name-${c.id}`} name="name" defaultValue={c.name} required className="input" />
                      </div>
                      <div style={{ width: 150 }}>
                        <label className="lbl" htmlFor={`price-${c.id}`}>Prix (F CFA)</label>
                        <input id={`price-${c.id}`} name="price" type="number" min={0} step={1} defaultValue={c.price} required className="input" />
                      </div>
                      <div style={{ width: 120 }}>
                        <label className="lbl" htmlFor={`unit-${c.id}`}>Comptage</label>
                        <SelectField
                          id={`unit-${c.id}`}
                          name="unit"
                          defaultValue={c.unit ?? "unité"}
                          options={[
                            { value: "unité", label: "Unité" },
                            { value: "nuit", label: "Nuit" },
                            { value: "jour", label: "Jour" },
                            { value: "séance", label: "Séance" },
                          ]}
                        />
                      </div>
                      <div style={{ width: 140 }}>
                        <label className="lbl" htmlFor={`category-${c.id}`}>Catégorie</label>
                        <SelectField
                          id={`category-${c.id}`}
                          name="category"
                          defaultValue={c.category ?? "intervention"}
                          options={[
                            ...(!activeCategories.some((cat) => cat.slug === c.category)
                              ? [{ value: c.category, label: categoryLabel(effectiveCategories, c.category) }]
                              : []),
                            ...activeCategories.map((cat) => ({ value: cat.slug, label: cat.name })),
                          ]}
                        />
                      </div>
                      <div style={{ width: 120 }}>
                        <label className="lbl" htmlFor={`cotation-${c.id}`}>Cotation</label>
                        <input id={`cotation-${c.id}`} name="cotation" defaultValue={c.cotation ?? ""} maxLength={50} placeholder="Ex. D5" className="input" />
                      </div>
                      <button type="submit" disabled={editPending} className="go" style={{ height: 52, width: "auto", padding: "0 24px", borderRadius: 14, fontSize: 15 }}>
                        {editPending ? "…" : "Enregistrer"}
                      </button>
                      <button type="button" onClick={() => setEditingId(null)} className="btn-secondary" style={{ height: 52 }}>
                        Annuler
                      </button>
                    </form>
                    {editState?.message && (
                      <p className={editState.success ? "text-sm text-accent" : "text-sm text-danger"}>{editState.message}</p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-nowrap text-[14px] font-extrabold text-ink">
                      <span className="truncate">{c.name}</span>
                      {c.category && (
                        <span className="shrink-0 rounded-md bg-accent-light px-1 py-0.5 text-[9px] font-bold text-accent-text">
                          {categoryLabel(effectiveCategories, c.category)}
                        </span>
                      )}
                      {c.cotation && <span className="shrink-0 rounded-md bg-[#DFF3EF] px-1 py-0.5 text-[9px] font-bold text-[#0B5F54]">{c.cotation}</span>}
                      {c.unit && c.unit !== "unité" && <span className="shrink-0 text-[10px] font-medium text-muted">({c.unit})</span>}
                    </div>
                    <b className="w-[68px] shrink-0 text-right text-[12px]">{fcfa(c.price)}</b>
                    <span className={`cd ${c.active ? "" : "off"} shrink-0`} style={{ width: 52, height: 22, fontSize: 10 }}>
                      {c.active ? "Actif" : "Inactif"}
                    </span>
                    {canAddEdit && (
                      <button type="button" onClick={() => setEditingId(c.id)} aria-label={`Modifier ${c.name}`} className="btn-edit-solid row-action" style={{ height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#475569", color: "#fff" }}>
                        Modifier
                      </button>
                    )}
                    {canManage && (
                      <>
                        <ConfirmActionButton
                          label={c.active ? "Désactiver" : "Réactiver"}
                          confirmTitle={c.active ? "Désactiver ce soin ?" : "Réactiver ce soin ?"}
                          confirmMessage={c.active ? "Le soin ne sera plus proposé à la facturation." : "Le soin sera à nouveau disponible."}
                          formAction={toggleCare}
                          hiddenInputs={[
                            { name: "id", value: c.id },
                            { name: "active", value: c.active ? "false" : "true" },
                          ]}
                          confirmClassName={c.active ? "btn-warning-solid" : "btn-primary"}
                          buttonClassName={c.active ? "btn-warning-solid row-action" : "btn-secondary row-action"}
                          buttonStyle={{ height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#dbeafe", color: "#1e40af" }}
                        />
                        <DeleteCareButton id={c.id} compact />
                      </>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}

      </section>

      <section className="card flex min-w-0 flex-col gap-3">
        <h2 className="text-lg font-extrabold">Catégories</h2>
        <p className="-mt-2 text-xs text-muted">Liste personnalisable de votre structure, utilisée pour classer les soins.</p>

        <div className="rounded-[18px] border-[1.5px] border-dashed border-accent bg-[#EEF8F6] p-[14px]">
          <h3 className="mb-2 text-sm font-extrabold text-ink">Ajouter une catégorie</h3>
          <form
            action={catCreateAction}
            className="flex items-end gap-2"
          >
            <div className="flex-1">
              <label className="lbl" htmlFor="category-name">Nom de la catégorie</label>
              <input id="category-name" name="name" placeholder="Ex. Hospitalisation" required className="input" style={{ height: 44 }} />
            </div>
            <button type="submit" disabled={catCreatePending} className="go" style={{ height: 44, width: "auto", padding: "0 20px", borderRadius: 12, fontSize: 14 }}>
              {catCreatePending ? "Ajout…" : "Enregistrer"}
            </button>
          </form>
          {catCreateState?.message && (
            <p className={catCreateState.success ? "mt-2 text-sm text-accent" : "mt-2 text-sm text-danger"}>{catCreateState.message}</p>
          )}
          {catCreateState?.errors?.name && (
            <p className="mt-1 text-sm text-danger">{catCreateState.errors.name}</p>
          )}
        </div>

        {effectiveCategories.length === 0 ? (
          <p className="py-3 text-sm text-muted">Aucune catégorie pour le moment.</p>
        ) : (
          <div>
            {effectiveCategories.map((cat) => (
              <div key={cat.id} className="ln flex-nowrap gap-1" style={{ paddingTop: 6, paddingBottom: 6 }}>
                {editingCategoryId === cat.id ? (
                  <div className="flex w-full flex-col gap-3">
                    <form action={catEditAction} className="flex flex-wrap items-end gap-3">
                      <input type="hidden" name="id" value={cat.id} />
                      <div className="min-w-[180px] flex-1">
                        <label className="lbl" htmlFor={`cat-name-${cat.id}`}>Nom de la catégorie</label>
                        <input id={`cat-name-${cat.id}`} name="name" defaultValue={cat.name} required className="input" />
                      </div>
                      <button type="submit" disabled={catEditPending} className="go" style={{ height: 52, width: "auto", padding: "0 24px", borderRadius: 14, fontSize: 15 }}>
                        {catEditPending ? "…" : "Enregistrer"}
                      </button>
                      <button type="button" onClick={() => setEditingCategoryId(null)} className="btn-secondary" style={{ height: 52 }}>
                        Annuler
                      </button>
                    </form>
                    {catEditState?.message && (
                      <p className={catEditState.success ? "text-sm text-accent" : "text-sm text-danger"}>{catEditState.message}</p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 truncate text-[14px] font-extrabold text-ink">{cat.name}</div>
                    <span className={`cd ${cat.active ? "" : "off"}`} style={{ width: 58, height: 22, fontSize: 10 }}>
                      {cat.active ? "Active" : "Inactive"}
                    </span>
                    {canManage && (
                      <>
                        <button type="button" onClick={() => setEditingCategoryId(cat.id)} aria-label={`Modifier ${cat.name}`} className="btn-edit-solid row-action" style={{ height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#475569", color: "#fff" }}>
                          Modifier
                        </button>
                        <ConfirmActionButton
                          label={cat.active ? "Désactiver" : "Réactiver"}
                          confirmTitle={cat.active ? "Désactiver cette catégorie ?" : "Réactiver cette catégorie ?"}
                          confirmMessage={cat.active ? "La catégorie ne sera plus proposée lors de la création d'un soin." : "La catégorie sera à nouveau disponible."}
                          formAction={toggleCareCategory}
                          hiddenInputs={[
                            { name: "id", value: cat.id },
                            { name: "active", value: cat.active ? "false" : "true" },
                          ]}
                          confirmClassName={cat.active ? "btn-warning-solid" : "btn-primary"}
                          buttonClassName={cat.active ? "btn-warning-solid row-action" : "btn-secondary row-action"}
                          buttonStyle={{ height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#dbeafe", color: "#1e40af" }}
                        />
                        <DeleteCategoryButton id={cat.id} compact />
                      </>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function DeleteCareButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(deleteCare, {});
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state?.success) setOpen(false);
  }, [state]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-danger-solid row-action"
        style={compact
          ? { height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#dc2626", color: "#fff" }
          : { height: 32, padding: "0 14px", borderRadius: 10, fontSize: 12, width: "auto", background: "#dc2626", color: "#fff" }}
        title={state?.message}
      >
        Supprimer
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => setOpen(false)}
        >
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">Supprimer ce soin ?</h3>
            <p className="mt-2 text-sm text-muted">
              Cette action est définitive. Un soin déjà utilisé dans une facture ne peut pas être supprimé.
            </p>
            {state?.message && <p className="mt-2 text-sm text-danger">{state.message}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary" style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}>
                Annuler
              </button>
              <form action={action}>
                <input type="hidden" name="id" value={id} />
                <button
                  type="submit"
                  disabled={pending}
                  className="btn-danger-solid"
                  style={{ height: 52, padding: "0 18px", borderRadius: 14, fontSize: 14, width: "auto" }}
                >
                  {pending ? "…" : "Supprimer"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DeleteCategoryButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(deleteCareCategory, undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state?.success) setOpen(false);
  }, [state]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-danger-solid row-action"
        style={compact
          ? { height: 26, padding: "0 8px", borderRadius: 8, fontSize: 10, width: "auto", background: "#dc2626", color: "#fff" }
          : { height: 32, padding: "0 14px", borderRadius: 10, fontSize: 12, width: "auto", background: "#dc2626", color: "#fff" }}
        title={state?.message}
      >
        Supprimer
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => setOpen(false)}
        >
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">Supprimer cette catégorie ?</h3>
            <p className="mt-2 text-sm text-muted">
              Cette action est définitive. Une catégorie utilisée par des soins ne peut pas être supprimée : désactivez-la plutôt.
            </p>
            {state?.message && <p className="mt-2 text-sm text-danger">{state.message}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary" style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}>
                Annuler
              </button>
              <form action={action}>
                <input type="hidden" name="id" value={id} />
                <button
                  type="submit"
                  disabled={pending}
                  className="btn-danger-solid"
                  style={{ height: 52, padding: "0 18px", borderRadius: 14, fontSize: 14, width: "auto" }}
                >
                  {pending ? "…" : "Supprimer"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
