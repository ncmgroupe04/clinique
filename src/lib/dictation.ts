/**
 * Découpage du texte dicté, partagé par les modules Ordonnances et Examens.
 *
 * La reconnaissance vocale du navigateur ne restitue jamais la ponctuation :
 * « NFS, glycémie, radio thorax » revient en « NFS glycémie radio thorax »,
 * collé sur une seule ligne. On reconstruit donc la ponctuation à partir des
 * mots prononcés (« virgule », « point-virgule ») avant de découper.
 */

const SPOKEN_PUNCTUATION: Array<[RegExp, string]> = [
  [/\bpoint[\s-]?virgule\b/gi, ";"],
  [/\bvirgule\b/gi, ","],
  [/\b(?:retour|saut) à la ligne\b/gi, "\n"],
  [/\bnouvelle ligne\b/gi, "\n"],
];

/** Remplace la ponctuation prononcée par les signes correspondants. */
export function normalizeSpokenPunctuation(text: string): string {
  return SPOKEN_PUNCTUATION.reduce(
    (acc, [pattern, punctuation]) => acc.replace(pattern, punctuation),
    text,
  );
}

const ACRONYMS = new Set([
  "nfs", "fns", "gs", "rh", "ecg", "eeg", "emg", "crp", "vs", "inr", "tp", "tca",
  "tsh", "t3", "t4", "vih", "hiv", "vbg", "gds", "ecbu", "idr", "rmn", "tdm",
  "asat", "alat", "ast", "alt", "ldh", "cpk", "bu", "gbu", "igg", "iga", "igm",
]);

/**
 * Met en forme un élément dicté : majuscule initiale et sigles en capitales
 * (nfs → NFS, ecg → ECG) pour qu'ils s'impriment correctement.
 */
export function formatDictatedItem(raw: string): string {
  const formatted = raw
    .split(/\s+/)
    .map((word) => {
      if (ACRONYMS.has(word.toLocaleLowerCase("fr"))) return word.toLocaleUpperCase("fr");
      if (word.length >= 2 && word.length <= 4 && word === word.toUpperCase()) return word;
      return word;
    })
    .join(" ");
  return formatted.charAt(0).toLocaleUpperCase("fr") + formatted.slice(1);
}

/**
 * Découpe une phrase dictée en éléments distincts.
 * Accepte la ponctuation réelle, la ponctuation prononcée (« virgule »)
 * et les retours à la ligne. Retire les doublons en gardant l'ordre.
 */
export function splitDictatedItems(text: string): string[] {
  const prepared = normalizeSpokenPunctuation(text);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of prepared.split(/[;,.\n]+/)) {
    const part = raw.replace(/\s+/g, " ").trim();
    if (part.replace(/\s/g, "").length < 2) continue;
    const label = formatDictatedItem(part);
    const key = label.toLocaleLowerCase("fr");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  return result;
}
