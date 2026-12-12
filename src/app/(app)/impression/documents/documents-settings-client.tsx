"use client";

import { useState } from "react";
import DocumentPaper from "@/components/documents/document-paper";
import { resetDocumentLayout, saveDocumentLayout, saveDocumentPermissions } from "@/app/actions/documents";
import { DEFAULT_DOCUMENT_LAYOUT, resolveDocumentLayout } from "@/lib/documents/layout";
import {
  CATEGORY_LABELS,
  type DocumentDefinition,
  type DocumentLayout,
  type DocumentStructure,
} from "@/lib/documents/types";

type RolePermission = { code: string; role: "docteur" | "cashier"; allowed: boolean };

export default function DocumentsSettingsClient({
  structure,
  documents,
  overrides,
  permissions: initialPermissions,
}: {
  structure: DocumentStructure;
  documents: DocumentDefinition[];
  overrides: Record<string, unknown>;
  permissions: RolePermission[];
}) {
  const [selectedCode, setSelectedCode] = useState(documents[0]?.code ?? "");
  const [layouts, setLayouts] = useState<Record<string, DocumentLayout>>(() =>
    Object.fromEntries(documents.map((doc) => [doc.code, resolveDocumentLayout(overrides[doc.code])])),
  );
  const [permissions, setPermissions] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const doc of documents) {
      for (const role of ["docteur", "cashier"] as const) {
        const override = initialPermissions.find((entry) => entry.code === doc.code && entry.role === role);
        map[`${doc.code}:${role}`] = override ? override.allowed : doc.roles.includes(role);
      }
    }
    return map;
  });
  const [permissionsMessage, setPermissionsMessage] = useState<string | null>(null);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSavePermissions = async () => {
    setSavingPermissions(true);
    setPermissionsMessage(null);
    const entries = documents.flatMap((doc) =>
      (["docteur", "cashier"] as const).map((role) => ({
        code: doc.code,
        role,
        allowed: permissions[`${doc.code}:${role}`] ?? false,
      })),
    );
    const result = await saveDocumentPermissions(entries);
    setSavingPermissions(false);
    setPermissionsMessage(result.message ?? null);
  };

  const selected = documents.find((doc) => doc.code === selectedCode) ?? documents[0];
  if (!selected) return null;
  const layout = layouts[selected.code] ?? DEFAULT_DOCUMENT_LAYOUT;
  const customized = Object.prototype.hasOwnProperty.call(overrides, selected.code);

  const update = (patch: Partial<DocumentLayout>) =>
    setLayouts((prev) => ({ ...prev, [selected.code]: { ...layout, ...patch } }));

  const toggleBlock = (index: number) => {
    const hidden = layout.hiddenBlocks.includes(index)
      ? layout.hiddenBlocks.filter((value) => value !== index)
      : [...layout.hiddenBlocks, index];
    update({ hiddenBlocks: hidden });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const result = await saveDocumentLayout(selected.code, layout);
    setSaving(false);
    setMessage(result.message ?? null);
  };

  const handleReset = async () => {
    setSaving(true);
    setMessage(null);
    const result = await resetDocumentLayout(selected.code);
    setSaving(false);
    setLayouts((prev) => ({ ...prev, [selected.code]: DEFAULT_DOCUMENT_LAYOUT }));
    setMessage(result.message ?? null);
  };

  const optionalBlocks = selected.blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => "optional" in block && block.optional);

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-ink">Droits d&apos;accès par rôle</h2>
            <p className="text-[11.5px] text-muted">
              Cochez les documents accessibles aux médecins et à la caisse. L&apos;administrateur de la structure garde
              toujours l&apos;accès.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSavePermissions}
            disabled={savingPermissions}
            className="btn-primary"
            style={{ height: 44, padding: "0 20px" }}
          >
            {savingPermissions ? "…" : "Enregistrer les droits"}
          </button>
        </div>
        {permissionsMessage ? (
          <p className="rounded-[10px] bg-[#f1f5f7] px-3 py-2 text-[12px] font-semibold text-muted">{permissionsMessage}</p>
        ) : null}
        <div className="max-h-[380px] overflow-auto rounded-[10px] border border-border">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-border text-left">
                <th className="px-3 py-2 font-bold">Document</th>
                <th className="w-[90px] px-2 py-2 text-center font-bold">Docteur</th>
                <th className="w-[90px] px-2 py-2 text-center font-bold">Caisse</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.code} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-1.5">
                    <span className="font-bold">{doc.code}</span> · {doc.shortTitle}
                  </td>
                  {(["docteur", "cashier"] as const).map((role) => {
                    const key = `${doc.code}:${role}`;
                    return (
                      <td key={role} className="px-2 py-1.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${doc.shortTitle} — ${role === "docteur" ? "docteur" : "caisse"}`}
                          checked={permissions[key] ?? false}
                          onChange={() =>
                            setPermissions((prev) => ({ ...prev, [key]: !(prev[key] ?? false) }))
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="card flex max-h-[70vh] flex-col gap-1 overflow-y-auto p-2 xl:sticky xl:top-4">
        {documents.map((doc) => (
          <button
            key={doc.code}
            type="button"
            onClick={() => {
              setSelectedCode(doc.code);
              setMessage(null);
            }}
            className={`flex items-start gap-2 rounded-[10px] px-3 py-2 text-left transition-colors ${
              doc.code === selected.code ? "bg-accent text-white" : "hover:bg-[#f1f5f7]"
            }`}
          >
            <span className={`mt-0.5 text-[10px] font-bold ${doc.code === selected.code ? "text-white/80" : "text-muted"}`}>
              {doc.code}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-bold leading-snug">{doc.shortTitle}</span>
              <span className={`block text-[10.5px] ${doc.code === selected.code ? "text-white/75" : "text-muted"}`}>
                {CATEGORY_LABELS[doc.category]}
                {Object.prototype.hasOwnProperty.call(overrides, doc.code) ? " · personnalisé" : ""}
              </span>
            </span>
          </button>
        ))}
      </aside>

      <div className="flex flex-col gap-4">
        <section className="card flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-bold text-ink">{selected.title}</h2>
              <p className="text-[11.5px] text-muted">
                {selected.code} · Format {selected.format}
                {customized ? " · mise en page personnalisée" : " · standard"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={saving || !customized}
                className="btn-secondary"
                style={{ height: 48, background: "#e6f2f0", color: "#0b7a6b", borderColor: "#0b7a6b" }}
              >
                Réinitialiser
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="btn-primary"
                style={{ height: 48, padding: "0 24px" }}
              >
                {saving ? "…" : "Enregistrer"}
              </button>
            </div>
          </div>

          {message ? <p className="rounded-[10px] bg-[#f1f5f7] px-3 py-2 text-[12px] font-semibold text-muted">{message}</p> : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="lbl">Marges (mm) : {layout.marginMm}</span>
              <input type="range" min={8} max={20} step={1} value={layout.marginMm} onChange={(event) => update({ marginMm: Number(event.target.value) })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="lbl">Taille du texte : {Math.round(layout.fontScale * 100)} %</span>
              <input type="range" min={0.85} max={1.2} step={0.05} value={layout.fontScale} onChange={(event) => update({ fontScale: Number(event.target.value) })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="lbl">Interligne des pointillés : {layout.lineSpacingMm} mm</span>
              <input type="range" min={6} max={12} step={0.5} value={layout.lineSpacingMm} onChange={(event) => update({ lineSpacingMm: Number(event.target.value) })} />
            </label>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <input type="checkbox" checked={layout.showLogo} onChange={(event) => update({ showLogo: event.target.checked })} />
              Afficher le logo
            </label>
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <input type="checkbox" checked={layout.showPatientBox} onChange={(event) => update({ showPatientBox: event.target.checked })} />
              Afficher le bloc patient
            </label>
            <label className={`flex items-center gap-2 text-[13px] font-medium ${selected.duplicate ? "text-ink" : "text-muted"}`}>
              <input
                type="checkbox"
                disabled={!selected.duplicate}
                checked={layout.duplicate && selected.duplicate}
                onChange={(event) => update({ duplicate: event.target.checked })}
              />
              Duplicata IPM / assurance
            </label>
          </div>

          {optionalBlocks.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted">Blocs facultatifs</h3>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {optionalBlocks.map(({ block, index }) => {
                  const title = block.kind === "section" ? block.title : block.kind === "table" || block.kind === "vitals" ? (block.title ?? `Tableau ${index + 1}`) : `Bloc ${index + 1}`;
                  return (
                    <label key={index} className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                      <input type="checkbox" checked={!layout.hiddenBlocks.includes(index)} onChange={() => toggleBlock(index)} />
                      {title}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        <div className="overflow-x-auto pb-4">
          <DocumentPaper
            definition={selected}
            structure={structure}
            layout={layout}
            values={{}}
            number={null}
          />
        </div>
        </div>
      </div>
    </div>
  );
}
