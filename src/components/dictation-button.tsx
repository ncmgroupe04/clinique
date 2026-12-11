"use client";

/**
 * Bouton de dictée vocale partagé par les modules Ordonnances et Examens.
 * Vert foncé à l'arrêt, rouge pendant l'écoute (avec le point qui clignote).
 */
export default function DictationButton({
  listening,
  onToggle,
  title,
}: {
  listening: boolean;
  onToggle: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={listening}
      title={title}
      className={`flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-[14px] border-[1.5px] px-4 text-[13.5px] font-bold transition-colors ${
        listening ? "border-[#B42318] bg-[#FDE8E8] text-[#B42318]" : "border-[#0B7A6B] bg-[#0B7A6B] text-white hover:bg-[#0B5F54]"
      }`}
    >
      {listening ? (
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#B42318] opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#B42318]" />
        </span>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8" />
        </svg>
      )}
      {listening ? "Arrêter" : "Dicter"}
    </button>
  );
}
