"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { createTicket, type CreateTicketState } from "@/app/actions/tickets";

type ChosenService = {
  id: string | null;
  label: string;
  price: number;
  other: boolean;
};

type Structure = {
  name: string;
  address?: string | null;
  phone?: string | null;
  header_text?: string | null;
  paper_width_mm?: number | null;
};

function fcfa(value: number): string {
  return `${value.toLocaleString("fr-FR")} F`;
}

export default function TicketStep({
  service,
  isAdmin,
  structure,
  nextReceipt,
  now,
}: {
  service: ChosenService;
  isAdmin: boolean;
  structure: Structure | null;
  nextReceipt: { year: number; number: number };
  now: string;
}) {
  const [state, action, pending] = useActionState<CreateTicketState, FormData>(createTicket, undefined);
  const [patientName, setPatientName] = useState("");
  const [advance, setAdvance] = useState("");
  const [payFull, setPayFull] = useState(false);
  const [adjustment, setAdjustment] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");

  const unitPrice = service.price;
  const adjustmentValue = Number(adjustment) || 0;
  const total = unitPrice + (isAdmin ? adjustmentValue : 0);
  const advanceValue = Math.max(0, Number(advance) || 0);
  const reste = Math.max(0, total - advanceValue);

  // Case « payer le total » : on remplit l'encaissement automatiquement.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (payFull) setAdvance(String(total));
  }, [payFull, total]);
  const paperWidth = structure?.paper_width_mm === 58 ? 58 : 80;

  return (
    <form action={action} className="flex flex-1 flex-col items-stretch gap-7 lg:flex-row">
      <section className="card flex w-full min-w-0 flex-1 flex-col gap-6">
        <div>
          <label className="lbl" htmlFor="patient_name">
            Nom et prénom
          </label>
          <input
            id="patient_name"
            name="patient_name"
            required
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            className="in in-lg"
          />
          {state?.errors?.patient_name && (
            <p className="mt-2 text-sm text-danger">{state.errors.patient_name}</p>
          )}
        </div>

        <div>
          <span className="lbl">Service choisi</span>
          <div className="flex h-[60px] items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-accent bg-accent-light px-[18px]">
            <div className="min-w-0 truncate">
              <b className="text-lg">{service.label}</b>{" "}
              <span className="text-[15px] font-semibold text-accent-text">
                · {fcfa(service.price)}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = !payFull;
                  setPayFull(next);
                  setAdvance(next ? String(total) : "");
                }}
                className="flex items-center gap-1 text-[14px] font-bold text-accent"
              >
                Tout encaisser {payFull ? "✓" : ""}
              </button>
              <Link
                href="/tickets/nouveau"
                className="x"
                style={{
                  width: "auto",
                  height: 40,
                  padding: "0 16px",
                  background: "#fff",
                  color: "#0B5F54",
                  fontSize: 13,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                Changer
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex-1">
            <div className="mb-1 flex h-[30px] items-center">
              <label className="lbl" htmlFor="total">
                Montant total (selon le service)
              </label>
            </div>
            <input
              id="total"
              type="number"
              value={total}
              readOnly
              className="in in-xl"
              style={{ background: "#EEF3F6", fontWeight: 800 }}
            />
          </div>
          {isAdmin && (
            <div className="flex-1">
              <div className="mb-1 flex h-[30px] items-center">
                <label className="lbl" htmlFor="adjustment">Ajustement (± 20 %)</label>
              </div>
              <input
                id="adjustment"
                name="total_adjustment"
                type="number"
                step={1}
                value={adjustment}
                onChange={(e) => setAdjustment(e.target.value)}
                className="in in-xl"
              />
            </div>
          )}
          <div className="sm:w-[200px] sm:flex-none">
            <div className="mb-1 flex h-[30px] items-center">
              <label className="lbl" htmlFor="advance">
                Encaissement (avance)
              </label>
            </div>
            <input
              id="advance"
              name="advance"
              type="text"
              inputMode="numeric"
              value={advance}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, "");
                setAdvance(digits);
                if (payFull && digits !== String(total)) setPayFull(false);
              }}
              placeholder="0"
              className="in in-xl"
            />
          </div>
          <div className="sm:w-[44px] sm:flex-none">
            <div className="mb-1 h-[30px]" />
            <div className="flex h-[60px] items-center justify-center rounded-[14px] border border-border bg-white">
              <input
                type="checkbox"
                name="pay_full"
                checked={payFull}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPayFull(checked);
                  setAdvance(checked ? String(total) : "");
                }}
                aria-label="Remplir l'encaissement avec le total"
                title="Remplir l'encaissement avec le total"
                className="h-5 w-5 accent-accent"
              />
            </div>
          </div>
          <div className="sm:w-[200px] sm:flex-none">
            <div className="mb-1 flex h-[30px] items-center">
              <label className="lbl" htmlFor="reste">
                Reste (automatique)
              </label>
            </div>
            <input
              id="reste"
              readOnly
              value={reste}
              className="in in-xl"
              style={{
                background: "#DFF3EF",
                borderColor: "#0B7A6B",
                color: "#0B5F54",
                fontWeight: 800,
              }}
            />
          </div>
        </div>

        {isAdmin && (
          <div className="w-full">
            <label className="lbl" htmlFor="adjustment_reason">Motif</label>
            <input
              id="adjustment_reason"
              name="adjustment_reason"
              type="text"
              minLength={5}
              value={adjustmentReason}
              onChange={(e) => setAdjustmentReason(e.target.value)}
              className="in"
              placeholder="Motif de l'ajustement"
              style={{ maxWidth: "100%" }}
            />
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-[18px]">
          <span className="text-[15px] font-semibold text-muted">
            Date prise sur l’ordinateur
          </span>
          <span className="rounded-full bg-[#F2F5F7] px-[18px] py-2.5 text-[15px] font-bold">
            {now}
          </span>
        </div>

        <input type="hidden" name="quantity" value={1} />
        {service.other ? (
          <>
            <input type="hidden" name="service_id" value="" />
            <input type="hidden" name="other_label" value={service.label} />
            <input type="hidden" name="other_price" value={service.price} />
          </>
        ) : (
          <input type="hidden" name="service_id" value={service.id ?? ""} />
        )}

        {state?.message && !state.ticketId && (
          <p className="text-sm text-danger">{state.message}</p>
        )}
      </section>

      <aside className="flex w-full flex-col gap-[18px] lg:w-[380px] lg:shrink-0">
        <section className="card flex flex-1 flex-col items-center gap-3">
          <div className="text-xs font-bold uppercase tracking-[1px] text-muted">
            Aperçu · Papier {paperWidth} mm
          </div>

          <div
            className="flex max-w-full flex-col gap-2.5 border border-border bg-[#FAFAF7] px-[18px] py-5 text-center text-[13px]"
            style={{ width: paperWidth === 58 ? 230 : 290, fontFamily: "ui-monospace, Menlo, monospace" }}
          >
            <div className="text-sm font-extrabold">{structure?.name ?? "—"}</div>
            {(structure?.address || structure?.phone) && (
              <div className="text-[11px] text-muted">
                {[structure.address, structure.phone && `Tél. ${structure.phone}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}

            <div className="border-t-2 border-dashed border-[#B9C7CF]" />

            <div className="text-[26px] font-extrabold text-accent">
              Reçu {nextReceipt.year}-{String(nextReceipt.number).padStart(4, "0")}
            </div>

            <div className="row" style={{ fontSize: 13 }}>
              <span>Nom</span>
              <span style={{ color: "#0B1F2A", fontWeight: 600 }}>{patientName || "—"}</span>
            </div>
            <div className="row" style={{ fontSize: 13 }}>
              <span>Service</span>
              <span style={{ color: "#0B1F2A", fontWeight: 600 }}>{service.label}</span>
            </div>
            <div className="row" style={{ fontSize: 13 }}>
              <span>Total</span>
              <span style={{ color: "#0B1F2A", fontWeight: 600 }}>{fcfa(total)}</span>
            </div>
            <div className="row" style={{ fontSize: 13 }}>
              <span>Encaissement</span>
              <span style={{ color: "#0B1F2A", fontWeight: 600 }}>{fcfa(advanceValue)}</span>
            </div>
            <div className="row" style={{ fontSize: 15, fontWeight: 800 }}>
              <span style={{ color: "#0B1F2A", fontWeight: 800 }}>RESTE</span>
              <span style={{ color: "#0B1F2A", fontWeight: 800 }}>{fcfa(reste)}</span>
            </div>

            <div className="border-t-2 border-dashed border-[#B9C7CF]" />

            <div>{now}</div>
            <div className="text-xs text-muted">Merci de votre visite</div>
          </div>
        </section>

        <button type="submit" disabled={pending} className="go">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2" />
            <rect x="7" y="14" width="10" height="7" />
          </svg>
          {pending ? "Enregistrement…" : "Imprimer le ticket"}
        </button>
      </aside>
    </form>
  );
}
