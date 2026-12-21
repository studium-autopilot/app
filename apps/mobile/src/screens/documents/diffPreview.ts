import type { DiffRun } from "@studium-autopilot/uni";

/**
 * A sentence's end: ".", "!" or "?" after a word of two letters or more ("Forum.", not "12.11." or "z. B.") or a closing bracket
 * or quote, then a capital. Group 1 is what stays with the sentence, group 2 the word before a dot.
 */
const SENTENCE_END = /((\p{L}{2,})\.|\p{L}{2}[!?]|[)\]"“”»][.!?]|[!?])\s+(?=\p{Lu})/gu;
/** Words that end in a dot without ending a sentence; a capital follows them in German ("Prof. Müller", "bzw. Upload"). */
const ABBREVIATIONS = new Set([
  "prof",
  "dr",
  "hr",
  "fr",
  "bzw",
  "vgl",
  "inkl",
  "ggf",
  "evtl",
  "ca",
  "usw",
  "insb",
  "bspw",
  "sog",
  "zzgl",
  "bzgl",
  "abs",
  "kap",
  "st",
  "nr",
  "tel",
  "str",
  "hrsg",
  "aufl",
  "bd",
  "jh",
  "mio",
  "mrd",
]);

/**
 * A closed edit row's text: each part from the start of the sentence where its first change stands to the end of the sentence
 * where its last one stands, the unchanged sentences around them left out (the row opens to the whole). The change itself is
 * never cut: with a line limit it ended in "…" where the new words began (review o3).
 */
export function diffPreview(parts: readonly (readonly DiffRun[])[]): DiffRun[][] {
  return parts.map(sentencesAround);
}

function sentencesAround(runs: readonly DiffRun[]): DiffRun[] {
  const first = runs.findIndex((run) => run.mark !== "same");
  if (first < 0) return [...runs];
  let last = runs.length - 1;
  while (runs[last]?.mark === "same") last--;
  const before = sentenceStart(text(runs.slice(0, first)), runs[first]?.text ?? "");
  const after = sentenceEnd(runs[last]?.text ?? "", text(runs.slice(last + 1)));
  return [
    ...(before ? [{ text: before, mark: "same" as const }] : []),
    ...runs.slice(first, last + 1),
    ...(after ? [{ text: after, mark: "same" as const }] : []),
  ];
}

const text = (runs: readonly DiffRun[]) => runs.map((run) => run.text).join(" ");

/** Where the sentences of `text` end, as the index after each one's last character; also where a week plan's topic splits (`courseWeek`). */
export function sentenceEnds(text: string): number[] {
  return [...text.matchAll(SENTENCE_END)]
    .filter((match) => !ABBREVIATIONS.has(match[2]?.toLowerCase() ?? ""))
    .map((match) => (match.index ?? 0) + (match[1]?.length ?? 0));
}

/** The unchanged words before a change from the start of their last sentence; none when the change begins a sentence. */
function sentenceStart(before: string, change: string): string {
  if (!before) return "";
  const start = sentenceEnds(`${before} ${change}`)
    .filter((end) => end <= before.length)
    .reduce((latest, end) => Math.max(latest, end), 0);
  return before.slice(start).trim();
}

/** The unchanged words after a change up to the end of the sentence they finish; none when the change ends a sentence. */
function sentenceEnd(change: string, after: string): string {
  if (!after) return "";
  // A change ending in a number and a dot ends its sentence before a capital too ("… im Hörsaal 21." "Fragen …").
  const word = /(\p{L}+)\.$/u.exec(change)?.[1]?.toLowerCase();
  if (/[.!?]$/.test(change) && /^\p{Lu}/u.test(after) && !(word && ABBREVIATIONS.has(word))) return "";
  const end = sentenceEnds(`${change} ${after}`).find((at) => at >= change.length);
  return end === undefined ? after : after.slice(0, Math.max(0, end - change.length - 1));
}
