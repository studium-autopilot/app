/**
 * A Lückentext as the card form shows it: "{{Vermögenslage}}" for a gap, without the number Anki's format puts into it. Cards are
 * stored, imported and exported as before ("{{c1::Vermögenslage}}"); only the form leaves the numbers out and puts them back.
 */
const NUMBERED = /^\{\{c\d{1,3}::/;

/** Every "{{…}}" without a number gets the next free one, one card per gap; what stands in a formula ("$…$") stays. */
export function numberGaps(text: string): string {
  let next = Math.max(0, ...[...text.matchAll(/\{\{c(\d{1,3})::/g)].map((gap) => Number(gap[1]))) + 1;
  let out = "";
  let from = 0;
  let inFormula = false;
  while (from < text.length) {
    const close = text.startsWith("{{", from) && !inFormula ? text.indexOf("}}", from + 2) : -1;
    if (close < 0) {
      if (text[from] === "$") inFormula = !inFormula;
      out += text[from++];
      continue;
    }
    const gap = text.slice(from, close + 2);
    const empty = !text.slice(from + 2, close).trim();
    out += NUMBERED.test(gap) || empty ? gap : `{{c${next++}::${gap.slice(2)}`;
    from = close + 2;
  }
  return out;
}

/** The text without its gaps' numbers where `numberGaps` brings the same ones back; else (two gaps on one card, …) as stored. */
export function plainGaps(text: string): string {
  const plain = text.replace(/\{\{c\d{1,3}::/g, "{{");
  return numberGaps(plain) === text ? plain : text;
}
