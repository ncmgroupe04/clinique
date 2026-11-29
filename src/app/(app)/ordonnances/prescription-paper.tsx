export type PaperLine = {
  id: string;
  label: string;
  dose: string;
  duration: string;
  quantity?: string | null;
};

export function splitPatientName(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return {
    prenoms: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
    nom: parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "",
  };
}

/** Aperçu imprimable d'une ordonnance, partagé entre la saisie et l'historique. */
export default function PrescriptionPaper({
  logoUrl,
  structure,
  today,
  number,
  patientPrenoms,
  patientNom,
  age,
  lines,
}: {
  logoUrl: string | null;
  structure: { name: string; address: string | null; phone: string | null; header_text: string | null } | null;
  today: string;
  number: string;
  patientPrenoms: string;
  patientNom: string;
  age: string;
  lines: PaperLine[];
}) {
  const clinicName = (structure?.name ?? "Clinique").replace(/\bGroupe\b/gi, "").replace(/\s+/g, " ").trim();

  return (
    <section
      className="paper relative mx-auto flex w-full max-w-[440px] flex-col overflow-hidden rounded-[16px] bg-white lg:max-w-none"
      style={{
        boxShadow: "0 10px 34px rgba(11,31,42,.10)",
        border: "1px solid #E6EDF1",
        aspectRatio: "148 / 210",
        padding: "22px 24px 18px",
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    >
      {/* En-tête */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Logo" style={{ maxHeight: 38, maxWidth: 120, objectFit: "contain", marginBottom: 4 }} />
          ) : null}
          <div
            className="text-[15px] font-extrabold leading-[1.2] text-[#0B1F2A]"
            style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}
          >
            {clinicName}
          </div>
          <div className="mt-1 text-[10px] font-medium leading-[1.5] text-[#6B818D]" style={{ overflowWrap: "anywhere" }}>
            {structure?.address ?? "Adresse de la structure"}
            <br />
            {structure?.phone ? `Tél. ${structure.phone}` : "Tél. —"}
          </div>
        </div>

        <div className="w-[150px] shrink-0 text-right text-[10px] leading-[1.55] text-[#4B5F6B]">
          <div className="font-semibold">{today}</div>
          <div className="font-bold text-[#0B1F2A]">N° {number}</div>
          <div className="mt-1.5 ml-auto w-fit border-t border-[#E2EAEF] pt-1.5 text-left" style={{ overflowWrap: "anywhere" }}>
            <div><span className="text-[#8CA1AC]">Prénoms : </span><span className="font-extrabold text-[#0B1F2A]">{patientPrenoms || "—"}</span></div>
            <div><span className="text-[#8CA1AC]">Nom : </span><span className="font-extrabold text-[#0B1F2A]">{patientNom || "—"}</span></div>
            <div><span className="text-[#8CA1AC]">Age : </span><span className="font-extrabold text-[#0B1F2A]">{age || "—"}</span></div>
          </div>
        </div>
      </div>

      {/* Titre */}
      <div className="mt-4 border-y border-[#E2EAEF] py-2 text-center">
        <div className="text-[16px] font-extrabold tracking-[4px] text-[#0B1F2A]">ORDONNANCE</div>
        <div className="mt-0.5 text-[9.5px] font-semibold tracking-[1.5px] text-[#8CA1AC]">MÉDECIN PRESCRIPTEUR</div>
      </div>

      {/* Lignes */}
      <div className="mt-3 flex flex-1 flex-col gap-0 overflow-hidden">
        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-[11px] font-semibold text-[#A9BAC3]">Les lignes prescrites apparaîtront ici.</p>
          </div>
        ) : (
          <div className="flex flex-col">
            {lines.map((l, i) => (
              <div key={l.id || i} className="flex items-start gap-2 border-b border-[#F1F5F7] py-[7px] text-[11.5px] leading-[1.35] last:border-b-0">
                <span className="w-[14px] shrink-0 font-extrabold text-[#0B5F54]">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[#0B1F2A]" style={{ overflowWrap: "anywhere" }}>{l.label}</div>
                  <div className="mt-[1px] text-[10px] font-medium text-[#6B818D]">
                    {l.dose}{l.quantity ? ` · Qté ${l.quantity}` : ""}
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap pt-[1px] text-[10.5px] font-bold text-[#0B1F2A]">
                  {l.duration}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Signature */}
      <div className="mt-2 flex justify-end">
        <div className="w-[170px] max-w-[60%] border-t border-[#C7D6DE] pt-1 text-right text-[9.5px] font-semibold text-[#6B818D]">
          Signature et cachet
        </div>
      </div>

      <div className="mt-2 text-center text-[9.5px] font-bold leading-[1.4] text-[#1A4FA0]">
        Veuillez rapporter l&apos;ordonnance au prochain rendez-vous !!!
      </div>
    </section>
  );
}

export function PrescriptionPrintStyles() {
  return (
    <style>{`@media print {
      @page { size: A5; margin: 11mm; }
      body *:not(.paper):not(.paper *):not(:has(.paper)) { display: none !important; }
      .paper { position: absolute !important; left: 0; top: 0; width: 100% !important; min-height: 187mm !important; aspect-ratio: auto !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; }
      .no-print { display: none !important; }
    }`}</style>
  );
}
