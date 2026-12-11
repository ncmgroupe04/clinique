/**
 * Analyse d'un médicament dicté : « Paracétamol 500, un comprimé trois fois par
 * jour pendant cinq jours ». On sépare le nom du médicament de sa posologie,
 * sa durée et sa quantité, puis l'écran rapproche le nom de la base locale.
 */
import { normalizeSpokenPunctuation } from "./dictation";

export type DictatedMedication = {
  /** Nom du médicament tel que dicté, sans la posologie. */
  name: string;
  /** « 1×3/jour », « 1 cp le soir »… ou null si rien n'a été dicté. */
  dose: string | null;
  /** « 5 jours » ou null. */
  duration: string | null;
  /** Quantité dictée explicitement (« quantité 30 ») ou null. */
  quantity: string | null;
};

const NUMBER_WORDS: Record<string, string> = {
  un: "1",
  une: "1",
  deux: "2",
  trois: "3",
  quatre: "4",
  cinq: "5",
  six: "6",
  sept: "7",
  huit: "8",
  neuf: "9",
  dix: "10",
  onze: "11",
  douze: "12",
  quinze: "15",
  vingt: "20",
  trente: "30",
};

function toDigits(text: string): string {
  return text.replace(
    /\b(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente)\b/gi,
    (word) => NUMBER_WORDS[word.toLowerCase()] ?? word,
  );
}

const UNITS =
  "comprim[ée]s?|cp|g[ée]lules?|sachets?|ampoules?|injections?|gouttes?|cuill[èe]res?|suppositoires?|bouff[ée]es?|ovules?";

const POSOLOGY_BODY =
  `(?:(?:\\b(?:1|2|3|4|5|6|7|8|9|10)\\s+)?(?:${UNITS})(?!\\p{L})` +
  "|\\bfois\\b|\\bmatin\\b|\\bmidi\\b|\\bsoir\\b|\\bpendant\\b|\\bdurant\\b" +
  "|\\bsi besoin\\b|\\bselon besoin\\b|\\bau besoin\\b|\\bquantit[ée]\\b|\\bqte\\b)";

/** Début de la posologie, n'importe où dans la phrase. */
const POSOLOGY_START = new RegExp(POSOLOGY_BODY, "iu");
/** Vrai si le segment commence directement par une posologie. */
const POSOLOGY_AT_START = new RegExp(`^${POSOLOGY_BODY}`, "iu");

const UNIT_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/comprim[ée]s?|\bcp\b/, "cp"],
  [/g[ée]lules?/, "gélule"],
  [/sachets?/, "sachet"],
  [/ampoules?/, "ampoule"],
  [/injections?/, "injection"],
  [/gouttes?/, "goutte"],
  [/cuill[èe]res?/, "cuillère"],
  [/suppositoires?/, "suppositoire"],
  [/bouff[ée]es?/, "bouffée"],
  [/ovules?/, "ovule"],
];

function unitFor(word: string): string | null {
  for (const [pattern, abbreviation] of UNIT_ABBREVIATIONS) {
    if (pattern.test(word)) return abbreviation;
  }
  return null;
}

/** Découpe la prise : « 2 gélules » → 2 gélules. Absent → 1 cp. */
function takeOf(value: string): { quantity: number; label: string } {
  const match = value.match(new RegExp(`\\b(\\d{1,2})\\s*(${UNITS})`));
  const quantity = match ? Number(match[1]) : 1;
  const unit = match ? unitFor(match[2]) : "cp";
  const label = !unit || unit === "cp" ? "cp" : quantity > 1 ? `${unit}s` : unit;
  return { quantity: quantity > 1 ? quantity : 1, label };
}

function parseDose(segment: string): string | null {
  const value = toDigits(segment).toLowerCase();

  if (/\b(?:si|selon|au) besoin\b/.test(value)) return "Selon besoin";

  // « une injection par jour », « 2 comprimés/jour »
  const single = value.match(new RegExp(`\\b(\\d{1,2})\\s*(${UNITS})\\s*(?:par|chaque|/)\\s*jour`));
  if (single) {
    const unit = unitFor(single[2]);
    if (unit) return `${Number(single[1])} ${unit}/jour`;
  }

  // « trois fois par jour »
  const perDay = value.match(/\b(\d{1,2})\s*fois\s*(?:par|chaque|\/)?\s*jour/);
  if (perDay) {
    const take = takeOf(value);
    return `${take.quantity}×${perDay[1]}/jour`;
  }

  const morning = /\bmatin\b/.test(value);
  const noon = /\bmidi\b/.test(value);
  const evening = /\bsoir\b/.test(value);
  const take = takeOf(value);

  if (morning && noon && evening) return `${take.quantity}×3/jour`;
  if (morning && evening) return `${take.quantity} ${take.label} matin et soir`;
  if (morning) return `${take.quantity} ${take.label} le matin`;
  if (noon) return `${take.quantity} ${take.label} à midi`;
  if (evening) return `${take.quantity} ${take.label} le soir`;

  return null;
}

function parseDuration(segment: string): string | null {
  const value = toDigits(segment).toLowerCase();
  const match = value.match(/\b(\d{1,3})\s*jours?\b/);
  return match ? `${match[1]} jours` : null;
}

function parseQuantity(segment: string): string | null {
  const value = toDigits(segment).toLowerCase();
  const match = value.match(/\b(?:quantit[ée]|qte|bo[îi]tes?)\s*(\d{1,3})\b/);
  return match ? match[1] : null;
}

/** Analyse une ligne dictée et renvoie le nom et la posologie détectés. */
export function parseDictatedMedication(segment: string): DictatedMedication {
  const cleaned = segment
    .replace(/\bs'?il vous pla[îi]t\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const spaced = toDigits(cleaned);
  const start = POSOLOGY_START.exec(spaced);
  const name = (start ? spaced.slice(0, start.index) : spaced)
    .replace(/[\s,;.:-]+$/, "")
    .trim();

  return {
    name: name ? name.charAt(0).toLocaleUpperCase("fr") + name.slice(1) : "",
    dose: parseDose(cleaned),
    duration: parseDuration(cleaned),
    quantity: parseQuantity(cleaned),
  };
}

/**
 * Regroupe le texte dicté en médicaments. La virgule sépare deux médicaments,
 * mais introduit aussi souvent la posologie : « Paracétamol, un comprimé le
 * soir, Amoxicilline, deux gélules matin et soir » donne deux médicaments.
 */
export function groupDictatedMedications(text: string): string[] {
  const parts = normalizeSpokenPunctuation(text)
    .split(/[;,.\n]+/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.replace(/\s/g, "").length >= 2);

  const grouped: string[] = [];
  for (const part of parts) {
    if (grouped.length > 0 && POSOLOGY_AT_START.test(toDigits(part))) {
      grouped[grouped.length - 1] = `${grouped[grouped.length - 1]} ${part}`;
    } else {
      grouped.push(part);
    }
  }
  return grouped;
}

/* ------------------------------------------------------------------ */
/* Rapprochement avec la base de médicaments                           */
/* ------------------------------------------------------------------ */

export type MedicationCandidate = {
  id: string;
  dci: string;
  brand: string | null;
  dosage: string | null;
};

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function digitsOf(value: string): string[] {
  return value.match(/\d+/g) ?? [];
}

/**
 * Terme à envoyer à la recherche de médicaments : on retire le dosage dicté
 * (« Paracétamol 500 », « Amoxicilline 1 g »), qui est stocké à part dans la
 * base et empêcherait la recherche de correspondre.
 */
export function medicationSearchTerm(name: string): string {
  const withoutDosage = name
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|g|gr|ui|iu|mcg|µg|ml|%|cp)?\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return withoutDosage || name.trim().split(/\s+/)[0] || name.trim();
}

/** Distance d'édition, pour tolérer une faute de reconnaissance vocale. */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const saved = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = saved;
    }
  }
  return previous[b.length];
}

/** Note pour un nom très proche écrit avec une faute (« amoxiciline »). */
function fuzzyScore(needle: string, candidate: string): number {
  const a = needle.replace(/\s/g, "");
  const b = candidate.replace(/\s/g, "");
  if (a.length < 5 || b.length < 5) return 0;
  const distance = levenshtein(a, b);
  const tolerance = Math.max(2, Math.floor(Math.max(a.length, b.length) * 0.2));
  return distance <= tolerance ? 75 - distance * 5 : 0;
}

/** Note de ressemblance entre le nom dicté et un médicament de la base. */
export function scoreMedication(spoken: string, medication: MedicationCandidate): number {
  const needle = normalize(spoken);
  if (!needle) return 0;

  let best = 0;
  for (const raw of [medication.dci, medication.brand ?? ""]) {
    const candidate = normalize(raw);
    if (!candidate) continue;
    if (candidate === needle) best = Math.max(best, 120);
    else if (needle.startsWith(candidate)) best = Math.max(best, 100);
    else if (needle.length >= 3 && candidate.startsWith(needle)) best = Math.max(best, 95);
    else {
      const words = candidate.split(" ").filter((word) => word.length >= 3);
      const hits = words.filter((word) => needle.includes(word)).length;
      if (hits > 0) best = Math.max(best, 40 + hits * 10);
      best = Math.max(best, fuzzyScore(needle, candidate));
    }
  }

  // Le dosage dicté (« 500 ») départage deux présentations du même produit.
  const dosage = normalize(medication.dosage ?? "");
  if (dosage && digitsOf(needle).some((digit) => digitsOf(dosage).includes(digit))) best += 15;

  return best;
}

/** Meilleur médicament de la base pour un nom dicté, ou null si aucun ne ressemble. */
export function pickBestMedication<T extends MedicationCandidate>(spoken: string, medications: T[]): T | null {
  let best: { medication: T; score: number } | null = null;
  for (const medication of medications) {
    const score = scoreMedication(spoken, medication);
    if (score >= 50 && (!best || score > best.score)) best = { medication, score };
  }
  return best?.medication ?? null;
}
