"use client";

import type { updateCashierClinicalAccess } from "@/app/actions/cashier-clinical-access";

export default function CashierClinicalAccessToggle({
  action,
  enabled,
}: {
  action: typeof updateCashierClinicalAccess;
  enabled: boolean;
}) {
  return (
    <section className="card grid gap-4">
      <div>
        <h2 className="text-lg font-extrabold">Autorisations caissier · Données cliniques</h2>
        <p className="mt-1 text-sm text-muted">
          Par défaut, les caissiers ne voient ni les examens ni les carnets patients. Vous pouvez leur
          ouvrir la lecture ; ils ne pourront rien créer ni modifier.
        </p>
      </div>
      <form
        action={action}
        className="flex items-center justify-between gap-4 rounded-[14px] border border-border bg-white p-4"
      >
        <div>
          <p className="font-bold text-ink">Accès en lecture aux examens et carnets</p>
          <p className="mt-1 text-sm text-muted">
            Consultation uniquement, pour les caissiers de cette structure.
          </p>
        </div>
        <input
          key={enabled ? "checked" : "unchecked"}
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked={enabled}
          aria-label="Accès en lecture aux examens et carnets"
          className="h-5 w-5 accent-accent"
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        />
      </form>
    </section>
  );
}
