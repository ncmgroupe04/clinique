"use client";

export default function PrintPageButton({ label = "Imprimer / PDF" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="btn-primary" style={{ width: "auto" }}>{label}</button>;
}
