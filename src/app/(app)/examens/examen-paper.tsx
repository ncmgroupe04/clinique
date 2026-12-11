export type ExamPaperLine = {
  id: string;
  label: string;
};

export type ExamPaperFormat = "A4" | "A5";

export function splitPatientName(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return {
    prenoms: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
    nom: parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "",
  };
}

/** Aperçu imprimable d'une demande d'examen, partagé entre la saisie et l'historique. */
export default function ExamPaper({
  logoUrl,
  structure,
  today,
  number,
  patientPrenoms,
  patientNom,
  age,
  lines,
  format = "A4",
}: {
  logoUrl: string | null;
  structure: { name: string; address: string | null; phone: string | null; header_text: string | null } | null;
  today: string;
  number: string;
  patientPrenoms: string;
  patientNom: string;
  age: string;
  lines: ExamPaperLine[];
  format?: ExamPaperFormat;
}) {
  const a5 = format === "A5";
  const clinicName = (structure?.name ?? "Clinique").replace(/\bGroupe\b/gi, "").replace(/\s+/g, " ").trim();

  return (
    <section
      className="paper exam-paper relative mx-auto flex w-full max-w-[440px] flex-col overflow-hidden rounded-[16px] bg-white lg:max-w-none"
      style={{
        boxShadow: "0 10px 34px rgba(11,31,42,.10)",
        border: "1px solid #E6EDF1",
        aspectRatio: a5 ? "148 / 210" : "210 / 297",
        padding: a5 ? "16px 18px 14px" : "22px 24px 18px",
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    >
      {/* En-tête, identique à la facture et à l'ordonnance */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              style={{ maxHeight: a5 ? 32 : 38, maxWidth: a5 ? 104 : 120, objectFit: "contain", marginBottom: 4 }}
            />
          ) : null}
          <div
            className={`${a5 ? "text-[13px]" : "text-[15px]"} font-extrabold leading-[1.2] text-[#0B1F2A]`}
            style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}
          >
            {clinicName}
          </div>
          <div
            className={`mt-1 ${a5 ? "text-[9px]" : "text-[10px]"} font-medium leading-[1.5] text-[#6B818D]`}
            style={{ overflowWrap: "anywhere" }}
          >
            {structure?.address ?? "Adresse de la structure"}
            <br />
            {structure?.phone ? `Tél. ${structure.phone}` : "Tél. —"}
            {structure?.header_text ? (
              <>
                <br />
                {structure.header_text}
              </>
            ) : null}
          </div>
        </div>

        <div
          className={`${a5 ? "w-[130px] text-[9px]" : "w-[150px] text-[10px]"} shrink-0 text-right leading-[1.55] text-[#4B5F6B]`}
        >
          <div className="font-semibold">{today}</div>
          <div className="font-bold text-[#0B1F2A]">N° {number}</div>
          <div className="mt-1.5 ml-auto w-fit border-t border-[#E2EAEF] pt-1.5 text-left" style={{ overflowWrap: "anywhere" }}>
            <div><span className="text-[#8CA1AC]">Prénoms : </span><span className="font-extrabold text-[#0B1F2A]">{patientPrenoms || "—"}</span></div>
            <div><span className="text-[#8CA1AC]">Nom : </span><span className="font-extrabold text-[#0B1F2A]">{patientNom || "—"}</span></div>
            <div><span className="text-[#8CA1AC]">Age : </span><span className="font-extrabold text-[#0B1F2A]">{age || "—"}</span></div>
          </div>
        </div>
      </div>

      {/* Titre du document */}
      <div className={`${a5 ? "mt-3.5 py-2" : "mt-4 py-2"} border-y border-[#E2EAEF] text-center`}>
        <div className={`${a5 ? "text-[14px] tracking-[3.5px]" : "text-[16px] tracking-[4px]"} font-extrabold text-[#0B1F2A]`}>
          EXAMEN
        </div>
        <div className={`mt-0.5 ${a5 ? "text-[8.5px]" : "text-[9.5px]"} font-semibold tracking-[1.5px] text-[#8CA1AC]`}>
          EXAMENS DEMANDÉS
        </div>
      </div>

      {/* Lignes d'examens */}
      <div className={`${a5 ? "mt-2.5" : "mt-3"} flex flex-1 flex-col overflow-hidden`}>
        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className={`${a5 ? "text-[10px]" : "text-[11px]"} font-semibold text-[#A9BAC3]`}>
              Les examens demandés apparaîtront ici.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            {lines.map((line, i) => (
              <div
                key={line.id || i}
                className={`border-b border-[#F1F5F7] last:border-b-0 ${a5 ? "py-[6px]" : "py-[7px]"}`}
              >
                <div className={`flex items-start gap-2 ${a5 ? "text-[10.5px]" : "text-[11.5px]"} leading-[1.35]`}>
                  <span className={`${a5 ? "w-[13px]" : "w-[14px]"} shrink-0 font-extrabold text-[#0B5F54]`}>{i + 1}.</span>
                  <div className="min-w-0 flex-1 font-bold text-[#0B1F2A]" style={{ overflowWrap: "anywhere" }}>
                    {line.label}
                  </div>
                </div>
                <div
                  className={`ml-[22px] mt-[2px] ${a5 ? "text-[8px]" : "text-[8.5px]"} font-semibold uppercase tracking-[1.2px] text-[#8CA1AC]`}
                >
                  Examen demandé
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Signature */}
      <div className="mt-2 flex justify-end">
        <div
          className={`${a5 ? "w-[145px] text-[8.5px]" : "w-[170px] text-[9.5px]"} max-w-[60%] border-t border-[#C7D6DE] pt-1 text-right font-semibold text-[#6B818D]`}
        >
          Signature et cachet
        </div>
      </div>

      <div className={`mt-2 text-center ${a5 ? "text-[8.5px]" : "text-[9.5px]"} font-bold leading-[1.4] text-[#1A4FA0]`}>
        Présentez ce document au laboratoire ou au service d&apos;imagerie.
      </div>
    </section>
  );
}

export function ExamPrintStyles({ format }: { format: ExamPaperFormat }) {
  const margin = format === "A5" ? "8mm" : "12mm";
  const minHeight = format === "A5" ? "194mm" : "273mm";
  return (
    <style>{`@media print {
      @page { size: ${format} portrait; margin: ${margin}; }
      body *:not(.paper):not(.paper *):not(:has(.paper)) { display: none !important; }
      .paper { position: absolute !important; left: 0; top: 0; width: 100% !important; max-width: none !important; min-height: ${minHeight} !important; aspect-ratio: auto !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; }
      .no-print { display: none !important; }
    }`}</style>
  );
}
