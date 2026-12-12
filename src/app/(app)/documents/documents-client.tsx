"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CATEGORY_LABELS, type DocumentCategory, type DocumentFormat } from "@/lib/documents/types";

export type DocumentListItem = {
  code: string;
  title: string;
  shortTitle: string;
  category: DocumentCategory;
  format: DocumentFormat;
  description: string;
  keywords: string[];
};

const FORMAT_LABELS: Record<DocumentFormat, string> = {
  A4: "A4",
  A5: "A5",
  "A4-paysage": "A4 paysage",
};

const ACTIVE_CHIP = { background: "#0b7a6b", borderColor: "#0b7a6b", color: "#fff" } as const;

export default function DocumentsClient({ documents }: { documents: DocumentListItem[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | DocumentCategory>("all");

  const categories = useMemo(() => {
    const seen: DocumentCategory[] = [];
    for (const doc of documents) if (!seen.includes(doc.category)) seen.push(doc.category);
    return seen;
  }, [documents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (category !== "all" && doc.category !== category) return false;
      if (!q) return true;
      const haystack = [doc.code, doc.title, doc.shortTitle, doc.description, ...doc.keywords]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [documents, query, category]);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Rechercher un document (ordonnance, certificat, pancarte…)"
        className="in w-full"
        aria-label="Rechercher un document"
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className="chip"
          style={category === "all" ? ACTIVE_CHIP : undefined}
        >
          Tous
        </button>
        {categories.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setCategory(value)}
            className="chip"
            style={category === value ? ACTIVE_CHIP : undefined}
          >
            {CATEGORY_LABELS[value]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-10 text-center text-sm font-semibold text-muted">Aucun document ne correspond à la recherche.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => (
            <article key={doc.code} className="card flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="chip">{doc.code}</span>
                <span className="chip">{FORMAT_LABELS[doc.format]}</span>
              </div>
              <h2 className="text-[15px] font-bold leading-snug text-ink">{doc.title}</h2>
              <p className="flex-1 text-[12.5px] leading-snug text-muted">{doc.description}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <Link
                  href={`/documents/${doc.code}?mode=vierge`}
                  className="btn-secondary flex-1 text-center"
                  style={{ height: 48 }}
                >
                  Imprimer vierge
                </Link>
                <Link
                  href={`/documents/${doc.code}`}
                  className="btn-primary flex-1 text-center"
                  style={{ height: 48, padding: "0 24px" }}
                >
                  Remplir
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
