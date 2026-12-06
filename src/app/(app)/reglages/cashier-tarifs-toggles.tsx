"use client";

import type { updateCashierTarifsAccess } from "@/app/actions/cashier-tarifs";

type CashierTarifsAction = typeof updateCashierTarifsAccess;

function ToggleRow({
  action,
  field,
  title,
  description,
  checked,
}: {
  action: CashierTarifsAction;
  field: "cashier_can_manage_tarifs_soins" | "cashier_can_manage_tarifs_tickets";
  title: string;
  description: string;
  checked: boolean;
}) {
  return (
    <form action={action} className="flex items-center justify-between gap-4 rounded-[14px] border border-border bg-white p-4">
      <input type="hidden" name="field" value={field} />
      <div>
        <p className="font-bold text-ink">{title}</p>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <input
        key={checked ? "checked" : "unchecked"}
        type="checkbox"
        name="enabled"
        value="true"
        defaultChecked={checked}
        aria-label={title}
        className="h-5 w-5 accent-accent"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      />
    </form>
  );
}

export default function CashierTarifsToggles({
  action,
  tarifsSoins,
  tarifsTickets,
}: {
  action: CashierTarifsAction;
  tarifsSoins: boolean;
  tarifsTickets: boolean;
}) {
  return (
    <section className="card grid gap-4">
      <div>
        <h2 className="text-lg font-extrabold">Autorisations caissier · Tarifs</h2>
        <p className="mt-1 text-sm text-muted">
          Les caissiers pourront ajouter et modifier, sans pouvoir supprimer ni activer/désactiver.
        </p>
      </div>
      <ToggleRow
        action={action}
        field="cashier_can_manage_tarifs_soins"
        title="Tarifs soins"
        description="Ajouter et modifier les tarifs des soins."
        checked={tarifsSoins}
      />
      <ToggleRow
        action={action}
        field="cashier_can_manage_tarifs_tickets"
        title="Tarifs tickets"
        description="Ajouter et modifier les tarifs des tickets."
        checked={tarifsTickets}
      />
    </section>
  );
}
