/**
 * A Lückentext as the card form shows it: "{{Vermögenslage}}" for a gap, without the number Anki's format puts into it. Cards are
 * stored, imported and exported as before ("{{c1::Vermögenslage}}"); only the form leaves the numbers out and puts them back.
 */

import { clozeNumbers } from "@studium-autopilot/core";

/** A gap's inside: braces in pairs, three deep, so a formula's own ("{{$e^{x_{1}}$}}") don't end it; else up to the first "}}". */
const INSIDE = "((?:[^{}]|\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\})*|[^]*?)";
/** A formula, which stays as it is, or a gap. A formula's dollars stand close to it, so "5 $, die {{Menge}}" holds none. */
const FORMULA_OR_GAP = new RegExp(`\\$\\$?(?!\\s)[^$]*[^\\s$]\\$\\$?|\\{\\{${INSIDE}\\}\\}`, "g");
const NUMBERED_GAP = new RegExp(`\\{\\{c(\\d{1,3})::${INSIDE}\\}\\}`, "g");

/** Every number in use, as the cards count them: also one inside another gap, which `numberedGaps` reads as that gap's text. */
const usedNumbers = (text: string) => clozeNumbers(text);

const numberedGaps = (text: string) =>
  [...text.matchAll(NUMBERED_GAP)].map(([, number, inner = ""]) => ({ number: Number(number), inner }));

/**
 * Every "{{…}}" without a number gets one, one card per gap. The number is the card's Lernstand, so a gap that `stored` (the card
 * before the edit) already had keeps its own: found by its words, or by its place where only words changed. Others get new ones.
 */
export function numberGaps(text: string, stored = ""): string {
  const before = numberedGaps(stored);
  const written = numberedGaps(text).map((gap) => gap.number);
  const free = new Map(before.filter((gap) => !written.includes(gap.number)).map((gap) => [gap.number, gap.inner]));
  const take = (number: number | undefined) => (number !== undefined && free.delete(number) ? number : undefined);

  const gaps = [...text.matchAll(FORMULA_OR_GAP)].flatMap(([, inner]) => (inner?.trim() ? [inner] : []));
  const isNumbered = (inner: string) => /^c\d{1,3}::/.test(inner);
  // Unchanged ones first where no gap came or went: of two gaps with the same word the edit may have changed either.
  const sameCount = gaps.length === before.length;
  const unchanged = gaps.map((inner, i) =>
    sameCount && before[i]?.inner === inner ? take(before[i]?.number) : undefined,
  );
  const sameWords = gaps.map((inner, i) =>
    isNumbered(inner) || unchanged[i] ? undefined : take([...free].find(([, words]) => words === inner)?.[0]),
  );
  const samePlace = gaps.map((inner, i) =>
    isNumbered(inner) || unchanged[i] || sameWords[i] || !sameCount ? undefined : take(before[i]?.number),
  );

  let next = Math.max(0, ...usedNumbers(text), ...usedNumbers(stored), ...before.map((gap) => gap.number)) + 1;
  let at = -1;
  return text.replace(FORMULA_OR_GAP, (whole: string, inner?: string) => {
    if (!inner?.trim()) return whole;
    at++;
    return isNumbered(inner) ? whole : `{{c${unchanged[at] ?? sameWords[at] ?? samePlace[at] ?? next++}::${inner}}}`;
  });
}

/** The text without its gaps' numbers where `numberGaps` brings the same ones back; as stored where two gaps share a card. */
export function plainGaps(text: string): string {
  const numbers = numberedGaps(text).map((gap) => gap.number);
  const plain = text.replace(NUMBERED_GAP, "{{$2}}");
  return new Set(numbers).size === numbers.length && numberGaps(plain, text) === text ? plain : text;
}

/** What the Lernstand calls a gap: its words, since the form shows no numbers and an edited card's needn't follow the text. */
export function gapName(text: string, number: number): string {
  const words = numberedGaps(text).flatMap((gap) => (gap.number === number ? [gap.inner.split("::")[0]] : []));
  return words.length ? `Lücke „${words.join(", ")}“` : `Lücke ${number}`;
}
