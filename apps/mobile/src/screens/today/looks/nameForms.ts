import { syllables } from "../../../ui/text";

/** At least this much of a word stays when it is shortened, or it names nothing. */
const SHORTEST = 4;

/**
 * A module's name for boxes of any width, longest first: whole ("Quant. Methoden"), its first word ("Quant."), and that word
 * shortened where it could be hyphenated, with the full stop of an abbreviation ("Jahresab.", "Jahres."). Never a module's code:
 * "B180" says nothing to a student who knows the course as Jahresabschluss.
 */
export function nameForms(name: string): string[] {
  const [first = name] = name.split(" ");
  const parts = syllables(first);
  const cut = parts
    .slice(0, -1)
    .map((_, i) => parts.slice(0, i + 1).join(""))
    .filter((form) => form.length >= SHORTEST)
    .map((form) => `${form.replace(/-$/, "")}.`)
    .reverse();
  return [...new Set([name, first, ...cut])];
}
