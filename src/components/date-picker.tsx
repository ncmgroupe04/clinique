"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const WEEKDAYS = ["lu", "ma", "me", "je", "ve", "sa", "di"];

function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function formatFr(iso: string): string {
  const date = parseIso(iso);
  return date ? date.toLocaleDateString("fr-FR") : "";
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

/** Grille de 6 semaines commençant un lundi. */
function monthGrid(view: Date): { date: Date; inMonth: boolean }[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    return { date, inMonth: date.getMonth() === view.getMonth() };
  });
}

type DatePickerProps = {
  /** Nom du champ caché soumis avec le formulaire. Omettre hors formulaire. */
  name?: string;
  id?: string;
  defaultValue?: string;
  /** Mode contrôlé : fournir value + onChange. */
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  ariaLabel?: string;
};

/**
 * Champ date avec calendrier maison (le sélecteur natif du navigateur n'est pas
 * stylable). Le champ visible est en lecture seule ; la valeur ISO part dans un
 * champ caché pour que les formulaires serveur continuent de recevoir AAAA-MM-JJ.
 */
export default function DatePicker({
  name,
  id,
  defaultValue = "",
  value,
  onChange,
  required = false,
  disabled = false,
  className = "w-full",
  style,
  placeholder = "jj/mm/aaaa",
  ariaLabel,
}: DatePickerProps) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const current = controlled ? value : internal;
  const selected = parseIso(current);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Date>(() => selected ?? new Date());
  const [focusDate, setFocusDate] = useState<Date>(() => selected ?? new Date());
  const [align, setAlign] = useState<"left" | "right">("left");
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");
  const [showYears, setShowYears] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const today = new Date();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || showYears) return;
    dayRefs.current.get(toIso(focusDate))?.focus();
  }, [open, focusDate, showYears]);

  const days = useMemo(() => monthGrid(view), [view]);
  const yearStart = Math.floor(view.getFullYear() / 12) * 12;

  function openPicker() {
    const base = selected ?? new Date();
    setView(new Date(base.getFullYear(), base.getMonth(), 1));
    setFocusDate(base);
    setShowYears(false);
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) {
      // Évite que le calendrier sorte de l'écran à droite ou en bas.
      setAlign(rect.left + 286 > window.innerWidth - 8 ? "right" : "left");
      setPlacement(rect.bottom + 340 > window.innerHeight ? "top" : "bottom");
    }
    setOpen(true);
  }

  function commit(date: Date) {
    const iso = toIso(date);
    if (!controlled) setInternal(iso);
    onChange?.(iso);
    setOpen(false);
  }

  function clear() {
    if (!controlled) setInternal("");
    onChange?.("");
    setOpen(false);
  }

  function moveFocus(event: React.KeyboardEvent) {
    if (showYears) return;
    let delta = 0;
    if (event.key === "ArrowLeft") delta = -1;
    else if (event.key === "ArrowRight") delta = 1;
    else if (event.key === "ArrowUp") delta = -7;
    else if (event.key === "ArrowDown") delta = 7;
    else return;
    event.preventDefault();
    const next = addDays(focusDate, delta);
    setFocusDate(next);
    if (next.getMonth() !== view.getMonth() || next.getFullYear() !== view.getFullYear()) {
      setView(new Date(next.getFullYear(), next.getMonth(), 1));
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <input
        id={id}
        type="text"
        readOnly
        required={required}
        disabled={disabled}
        value={formatFr(current)}
        placeholder={placeholder}
        onClick={() => (open ? setOpen(false) : openPicker())}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (open) setOpen(false);
            else openPicker();
          }
        }}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        className="input cursor-pointer pr-11"
        style={style}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-label="Ouvrir le calendrier"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-accent"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choisir une date"
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            else moveFocus(event);
          }}
          className={`absolute z-50 w-[286px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-3 shadow-[0_18px_50px_rgba(11,31,42,0.18)] ${
            align === "right" ? "right-0" : "left-0"
          } ${placement === "top" ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"}`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setView(
                  showYears
                    ? new Date(view.getFullYear() - 12, view.getMonth(), 1)
                    : addMonths(view, -1),
                )
              }
              aria-label={showYears ? "Période précédente" : "Mois précédent"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-bg hover:text-ink"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setShowYears((value) => !value)}
              aria-expanded={showYears}
              className="flex items-center gap-1 rounded-[8px] px-2 py-1 text-sm font-extrabold capitalize text-ink transition-colors hover:bg-bg"
            >
              {showYears ? `${yearStart} – ${yearStart + 11}` : `${MONTHS[view.getMonth()]} ${view.getFullYear()}`}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <button
              type="button"
              onClick={() =>
                setView(
                  showYears
                    ? new Date(view.getFullYear() + 12, view.getMonth(), 1)
                    : addMonths(view, 1),
                )
              }
              aria-label={showYears ? "Période suivante" : "Mois suivant"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-bg hover:text-ink"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>

          {showYears ? (
            <div className="grid grid-cols-3 gap-1 py-1">
              {Array.from({ length: 12 }, (_, index) => yearStart + index).map((year) => {
                const isCurrent = year === view.getFullYear();
                const isThisYear = year === today.getFullYear();
                return (
                  <button
                    key={year}
                    type="button"
                    onClick={() => {
                      const next = new Date(year, view.getMonth(), 1);
                      setView(next);
                      setFocusDate(next);
                      setShowYears(false);
                    }}
                    aria-pressed={isCurrent}
                    className={`h-10 rounded-[10px] text-[13px] font-bold transition-colors ${
                      isCurrent
                        ? "bg-accent text-white"
                        : isThisYear
                          ? "text-accent ring-1 ring-inset ring-accent/50 hover:bg-accent-light"
                          : "text-ink hover:bg-bg"
                    }`}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {WEEKDAYS.map((day) => (
                <span key={day} className="py-1 text-[10px] font-bold uppercase tracking-wide text-muted">
                  {day}
                </span>
              ))}
              {days.map(({ date, inMonth }) => {
                const iso = toIso(date);
                const isSelected = selected ? sameDay(date, selected) : false;
                const isToday = sameDay(date, today);
                return (
                  <button
                    key={iso}
                    ref={(element) => {
                      if (element) dayRefs.current.set(iso, element);
                      else dayRefs.current.delete(iso);
                    }}
                    type="button"
                    tabIndex={sameDay(date, focusDate) ? 0 : -1}
                    onClick={() => commit(date)}
                    aria-label={date.toLocaleDateString("fr-FR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                    aria-pressed={isSelected}
                    className={`h-9 rounded-full text-[13px] font-semibold transition-colors ${
                      isSelected
                        ? "bg-accent text-white"
                        : isToday
                          ? "text-accent ring-1 ring-inset ring-accent/50 hover:bg-accent-light"
                          : inMonth
                            ? "text-ink hover:bg-bg"
                            : "text-muted/50 hover:bg-bg"
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
            <button
              type="button"
              onClick={clear}
              className="rounded px-2 py-1 text-xs font-bold text-muted transition-colors hover:text-danger"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setView(new Date(now.getFullYear(), now.getMonth(), 1));
                setFocusDate(now);
              }}
              className="rounded px-2 py-1 text-xs font-bold text-accent transition-colors hover:bg-accent-light"
            >
              Aujourd&apos;hui
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
