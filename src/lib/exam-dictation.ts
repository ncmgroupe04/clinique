/**
 * Découpe une phrase dictée en examens distincts.
 * Le médecin dicte « NFS, glycémie ; radio thorax » : chaque segment devient
 * une ligne, la ponctuation servant de séparateur. La ponctuation prononcée
 * (« virgule », « point-virgule ») est acceptée aussi, car la reconnaissance
 * vocale du navigateur ne l'ajoute pas d'elle-même.
 */
import { splitDictatedItems } from "./dictation";

export { normalizeSpokenPunctuation, splitDictatedItems } from "./dictation";

export function splitDictatedExams(text: string): string[] {
  return splitDictatedItems(text);
}
