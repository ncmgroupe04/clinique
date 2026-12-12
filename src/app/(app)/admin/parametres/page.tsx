import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { updatePlatformSetting } from "@/app/actions/platform";
import ScreenHeader from "../../screen-header";
import SelectField from "@/components/select-field";

const SETTINGS = [
  { key: "platform_name", label: "Nom de la plateforme", placeholder: "Tickets de caisse" },
  { key: "currency", label: "Devise", placeholder: "F CFA" },
  { key: "vat_rate", label: "Taux de TVA (%)", placeholder: "0" },
  { key: "support_email", label: "E-mail du support", placeholder: "support@exemple.sn" },
  { key: "default_plan", label: "Formule par défaut", placeholder: "—" },
  { key: "lock_timeout_minutes", label: "Verrouillage auto (minutes)", placeholder: "10" },
];

export default async function ParametresPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await connection();
  const { saved } = await searchParams;
  await requireRole("platform_admin");
  const supabase = createServiceClient();
  const [{ data }, { data: plans }] = await Promise.all([
    supabase.from("platform_settings").select("key, value"),
    supabase.from("subscription_plans").select("id, name").order("name"),
  ]);
  const values = new Map((data ?? []).map((s) => [s.key, s.value]));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Paramètres globaux" subtitle="Valeurs appliquées à l'ensemble de la plateforme." />

      {saved === "invalid_timeout" ? (
        <p className="rounded-[12px] bg-red-50 px-4 py-3 text-sm font-semibold text-danger">
          Durée invalide : choisissez entre 1 et 60 minutes.
        </p>
      ) : saved === "invalid_vat" ? (
        <p className="rounded-[12px] bg-red-50 px-4 py-3 text-sm font-semibold text-danger">Taux de TVA invalide (0 à 100).</p>
      ) : saved === "invalid_support_email" ? (
        <p className="rounded-[12px] bg-red-50 px-4 py-3 text-sm font-semibold text-danger">E-mail support invalide.</p>
      ) : saved === "invalid_default_plan" ? (
        <p className="rounded-[12px] bg-red-50 px-4 py-3 text-sm font-semibold text-danger">Formule introuvable.</p>
      ) : saved ? (
        <p className="rounded-[12px] bg-accent/10 px-4 py-3 text-sm font-semibold text-accent">
          Paramètre « {SETTINGS.find((s) => s.key === saved)?.label ?? saved} » enregistré.
        </p>
      ) : null}

      <section className="card flex flex-col gap-4">
        {SETTINGS.map((s) => (
          <form key={s.key} action={updatePlatformSetting} className="flex flex-wrap items-end gap-3 border-b border-border pb-4 last:border-0 last:pb-0">
            <input type="hidden" name="key" value={s.key} />
            <div className="min-w-[260px] flex-1">
              <label className="lbl" htmlFor={`set-${s.key}`}>{s.label}</label>
              {s.key === "default_plan" ? (
                <SelectField
                  id={`set-${s.key}`}
                  name="value"
                  options={[
                    { value: "", label: "Aucune formule par défaut" },
                    ...(plans ?? []).map((p) => ({ value: String(p.id), label: String(p.name) })),
                  ]}
                  defaultValue={values.get(s.key) ?? ""}
                />
              ) : (
                <input id={`set-${s.key}`} name="value" defaultValue={values.get(s.key) ?? ""} placeholder={s.placeholder} className="input" type={s.key === "support_email" ? "email" : s.key === "vat_rate" ? "number" : "text"} min={s.key === "vat_rate" ? 0 : undefined} max={s.key === "vat_rate" ? 100 : undefined} />
              )}
            </div>
            <button type="submit" className="btn-secondary" style={{ height: 52, padding: "0 16px", borderRadius: 12, fontSize: 13, width: "auto" }}>Enregistrer</button>
          </form>
        ))}
      </section>
    </div>
  );
}
