// Conversion d'un montant en lettres, pour la mention légale des factures :
// « Cette présente facture est arrêtée à la somme de : cent huit mille francs CFA ».

const UNITS = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
  "dix-sept",
  "dix-huit",
  "dix-neuf",
] as const;

const TENS = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "", "quatre-vingt", ""] as const;

/** « deux cents » → « deux cent » devant « mille ». */
function stripPluralS(text: string): string {
  return text.replace(/(cents|vingts)$/, (match) => match.slice(0, -1));
}

function under100(n: number): string {
  if (n < 20) return UNITS[n];
  if (n < 70) {
    const tens = Math.floor(n / 10);
    const unit = n % 10;
    if (unit === 0) return TENS[tens];
    if (unit === 1) return `${TENS[tens]} et un`;
    return `${TENS[tens]}-${UNITS[unit]}`;
  }
  if (n < 80) {
    if (n === 71) return "soixante et onze";
    return `soixante-${UNITS[n - 60]}`;
  }
  const rest = n - 80;
  if (rest === 0) return "quatre-vingts";
  return `quatre-vingt-${UNITS[rest]}`;
}

function under1000(n: number): string {
  if (n < 100) return under100(n);
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds === 1) return rest === 0 ? "cent" : `cent ${under100(rest)}`;
  const scale = rest === 0 ? "cents" : "cent";
  return `${UNITS[hundreds]} ${scale}${rest === 0 ? "" : ` ${under100(rest)}`}`;
}

const SCALES = [
  { value: 1_000_000_000, singular: "milliard", plural: "milliards" },
  { value: 1_000_000, singular: "million", plural: "millions" },
  { value: 1000, singular: "mille", plural: "mille" },
] as const;

function convert(n: number): string {
  if (n < 1000) return under1000(n);
  for (const scale of SCALES) {
    if (n < scale.value) continue;
    const quantity = Math.floor(n / scale.value);
    const rest = n % scale.value;
    let head: string;
    if (scale.value === 1000) {
      head = quantity === 1 ? "mille" : `${stripPluralS(convert(quantity))} mille`;
    } else {
      head = `${quantity === 1 ? "un" : convert(quantity)} ${quantity === 1 ? scale.singular : scale.plural}`;
    }
    return rest === 0 ? head : `${head} ${convert(rest)}`;
  }
  return under1000(n);
}

/** Écrit un nombre entier en lettres (français), ex. 108000 → « cent huit mille ». */
export function numberToFrenchWords(value: number): string {
  if (!Number.isFinite(value)) return "zéro";
  const n = Math.floor(Math.abs(value));
  if (n === 0) return "zéro";
  return convert(n);
}

/** « franc CFA » → « francs CFA » (seul le premier mot prend le pluriel). */
function pluralizeCurrency(currency: string): string {
  const [first, ...rest] = currency.split(" ");
  const pluralFirst = first.endsWith("s") ? first : `${first}s`;
  return [pluralFirst, ...rest].join(" ");
}

/** Écrit un montant en lettres avec sa devise, ex. 108000 → « cent huit mille francs CFA ». */
export function amountToFrenchWords(amount: number, currency = "franc CFA"): string {
  const value = Math.round(Math.abs(amount));
  const words = numberToFrenchWords(value);
  const label = value > 1 ? pluralizeCurrency(currency) : currency;
  return `${words} ${label}`;
}

// « ... à la somme de : » ou « ... à la somme de » en fin de ligne.
// Analyse linéaire (sans regex ambiguë) pour éviter ReDoS sur entrée longue.
function findPlaceholder(line: string): { text: string; index: number } | null {
  let start = 0;
  while ((start = line.indexOf("{{", start)) !== -1) {
    const end = line.indexOf("}}", start + 2);
    if (end === -1) return null;
    const inside = line.slice(start + 2, end).trim().toLowerCase();
    if (inside === "montant_en_lettres" || inside === "total_en_lettres") {
      return { text: line.slice(start, end + 2), index: start };
    }
    start += 2;
  }
  return null;
}
function hasSummeDeAtEnd(normalizedLine: string): boolean {
  let value = normalizedLine.trimEnd();
  if (value.endsWith(":")) value = value.slice(0, -1).trimEnd();
  const phrase = "somme de";
  if (!value.endsWith(phrase)) return false;
  const before = value.slice(0, -phrase.length);
  return before.length === 0 || !/[a-z0-9_]/i.test(before[before.length - 1]);
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export type AmountInWordsSplit = {
  before: string;
  amountText: string | null;
  after: string;
};

/**
 * Découpe une ligne de mention pour pouvoir afficher le montant en lettres
 * dans un style distinct (gras, surligné), sans perdre le texte autour.
 */
export function splitAmountInWords(line: string, amount: number): AmountInWordsSplit {
  if (typeof line !== "string" || !line) return { before: "", amountText: null, after: "" };
  const words = amountToFrenchWords(amount);
  const placeholder = findPlaceholder(line);
  if (placeholder) {
    return {
      before: line.slice(0, placeholder.index),
      amountText: words,
      after: line.slice(placeholder.index + placeholder.text.length),
    };
  }
  if (hasSummeDeAtEnd(normalize(line))) {
    return { before: line.trimEnd(), amountText: words, after: "" };
  }
  return { before: line, amountText: null, after: "" };
}

/**
 * Applique le montant en lettres à une ligne de mention.
 *
 * Deux usages sont acceptés :
 * - le jeton `{{montant_en_lettres}}` (ou `{{total_en_lettres}}`) ;
 * - automatiquement, une ligne qui se termine par « somme de : » ou « somme de ».
 */
export function applyAmountInWords(line: string, amount: number): string {
  if (typeof line !== "string" || !line) return "";
  const { before, amountText, after } = splitAmountInWords(line, amount);
  if (!amountText) return line;
  const separator = before && !before.endsWith(" ") ? " " : "";
  return `${before}${separator}${amountText}${after}`;
}
