import { splitAmountInWords } from "@/lib/amount-in-words";

/**
 * Affiche une ligne de mention en mettant le montant en lettres en gras et
 * surligné, pour qu'il ressorte à l'impression.
 */
export default function AmountInWordsText({ text, amount }: { text: string; amount: number }) {
  if (typeof text !== "string" || !text) return null;
  const { before, amountText, after } = splitAmountInWords(text, amount);
  if (!amountText) return <>{text}</>;
  return (
    <>
      {before}
      {before && !before.endsWith(" ") ? " " : null}
      <strong className="font-extrabold not-italic">{amountText}</strong>
      {after}
    </>
  );
}
