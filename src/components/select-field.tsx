"use client";

import { useEffect, useRef, useState } from "react";

export type SelectOption = { value: string; label: string };

type SelectFieldProps = {
  /** Champ caché soumis dans les formulaires serveur. */
  name?: string;
  id?: string;
  options: SelectOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  ariaLabel?: string;
  title?: string;
};

/**
 * Liste déroulante au style unique de la plateforme :
 * champ blanc à bordure verte, panneau gris arrondi, option active en gris foncé.
 * Remplace le <select> natif (dont le panneau n'est pas stylable).
 */
export default function SelectField({
  name,
  id,
  options,
  defaultValue = "",
  value,
  onChange,
  disabled = false,
  required = false,
  className = "",
  style,
  placeholder = "Choisir…",
  ariaLabel,
  title,
}: SelectFieldProps) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const current = controlled ? value : internal;
  const selected = options.find((option) => option.value === current);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Les anciens appels passaient souvent className="input" et un style de
  // hauteur : ces valeurs doivent aller au bouton, pas au conteneur.
  const wrapperClass = className
    .split(/\s+/)
    .filter((token) => token && token !== "input" && token !== "in")
    .join(" ");
  const { height, ...wrapperStyle } = style ?? {};
  const buttonStyle = height === undefined ? undefined : { height };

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

  function choose(option: SelectOption) {
    if (!controlled) setInternal(option.value);
    onChange?.(option.value);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={`relative ${wrapperClass}`} style={wrapperStyle}>
      {name ? <input type="hidden" name={name} value={current} required={required} /> : null}
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen((value) => !value);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={title ?? selected?.label}
        className={`input flex w-full items-center justify-center gap-3 text-center text-[15px] font-bold text-ink disabled:opacity-60 ${open ? "border-accent ring-[3px] ring-accent/10" : ""}`}
      >
        <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 top-[calc(100%+5px)] z-50 overflow-hidden rounded-[10px] bg-[#ececec] py-1 shadow-[0_15px_30px_rgba(11,31,42,0.20)]"
        >
          {options.map((option) => {
            const isSelected = option.value === current;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(option)}
                className={`flex w-full items-center px-3 py-[9px] text-left text-[14px] transition-colors ${
                  isSelected
                    ? "bg-[#d6d6d6] font-bold text-ink"
                    : "font-semibold text-ink hover:bg-[#dedede]"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
