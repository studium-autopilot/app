/**
 * Search over the university's programmes as a student types: every word typed must find a word of the programme, from its
 * start ("psych" finds Psychologie) or, from four letters on, inside a compound ("informatik" finds Medieninformatik); a word
 * ending in "e" also as the stem a compound joins ("Geschichte" finds Geschichtswissenschaft). Case,
 * accents and umlauts don't matter, nor whether they are written out ("Oekologie", "Ökologie"). A degree written with its dot
 * ("M.Sc.", "B.A.") or as "MSc" asks for that degree; "Bachelor" and "Master" for any of theirs. Common short forms (BWL, VWL,
 * Wiwi, EcoBA, PIR) and a name's initials ("IBA", "ML") find their programme, and so does its name in the other language
 * ("Psychology", "Volkswirtschaftslehre": `OTHER_NAMES`).
 */
import { foldForSearch } from "../../text";
import { OTHER_NAMES } from "./programmeOtherNames";
import { UNIVERSITY_PROGRAMMES, type UniversityProgramme } from "./universityProgrammes";

/** What the search reads of a programme. */
type Searched = Pick<UniversityProgramme, "name" | "official">;

export interface ProgrammeHits<T = UniversityProgramme> {
  /** The best matches, best first. */
  hits: T[];
  /** Matches left out after `limit`. */
  more: number;
}

const DEGREE = "#";
/** Each degree marker, and the word that asks for any degree of its level. */
const LEVEL: Readonly<Record<string, string>> = {
  [`${DEGREE}ba`]: "bachelor",
  [`${DEGREE}bsc`]: "bachelor",
  [`${DEGREE}bed`]: "bachelor",
  [`${DEGREE}ma`]: "master",
  [`${DEGREE}msc`]: "master",
  [`${DEGREE}med`]: "master",
  [`${DEGREE}llm`]: "master",
};

/**
 * Short forms students use, each with the words of the names it stands for. Search help, not a list of programmes: a short form
 * finds only what the list has.
 */
const SHORT_FORMS: Readonly<Record<string, readonly string[]>> = {
  bwl: ["betriebswirtschaftslehre", "business administration"],
  vwl: ["volkswirtschaftslehre", "economics"],
  wiwi: ["wirtschaftswissenschaft", "economics", "business"],
  ecoba: ["economics and business administration"],
  daz: ["deutsch als zweitsprache"],
  eifa: ["interkulturelle deutsch französische studien"],
  ekw: ["empirische kulturwissenschaft"],
  pir: ["peace research and international relations"],
  klipp: ["klinische psychologie und psychotherapie"],
  mppsc: ["public policy and social change"],
  madre: ["demokratie und regieren in europa"],
  powi: ["politikwissenschaft"],
  mewi: ["medienwissenschaft"],
  nwt: ["naturwissenschaft und technik"],
  rsw: ["romanische sprachwissenschaft"],
  ufg: ["ur und frühgeschichtliche archäologie"],
  nf: ["nebenfach"],
  nebenfach: ["nf"],
};

/** Words initials leave out ("Peace Research and International Relations" is PRIR). */
const MINOR = new Set([
  "and",
  "und",
  "of",
  "in",
  "im",
  "mit",
  "der",
  "die",
  "das",
  "des",
  "dem",
  "the",
  "for",
  "fur",
  "an",
  "auf",
  "with",
  "fach",
]);

/**
 * Folded for comparison, umlauts written out folded too ("ae" as "a"), and degrees as one marker ("b.sc." → "#bsc"). Without
 * dots, "BEd", "MEd", "BA" and "MA" count by their capitals (and "bed" in any case), so lowercase "med", "ba" and "ma" keep
 * matching the starts of Medienwissenschaft, Medizin, Bachelor and Mathematik while typing.
 */
function fold(text: string): string {
  const cased = text.replace(/\b([BM])Ed\b/g, ` ${DEGREE}$1ed `).replace(/\b([BM])A\b/g, ` ${DEGREE}$1a `);
  return foldForSearch(cased)
    .replace(/ß/g, "ss")
    .replace(/([aou])e/g, "$1")
    .replace(/\b(b|m)\s*\.\s*(sc|a|ed)\b\.?/g, ` ${DEGREE}$1$2 `)
    .replace(/\b(b|m)\s+(sc|a|ed)\b/g, ` ${DEGREE}$1$2 `)
    .replace(/\b(bsc|msc|bed)\b/g, ` ${DEGREE}$1 `)
    .replace(/\bll\s*\.?\s*m\b\.?/g, ` ${DEGREE}llm `);
}

const wordsIn = (folded: string) => folded.split(/[^\p{L}\p{N}#]+/u).filter((word) => word !== "");

/** The initials of each part of a name (parts end at a slash, dash, colon, comma or bracket) of two words or more. */
function initials(name: string): string[] {
  return name
    .split(/\s+[-–/]\s+|[/:,()]/)
    .map((part) => wordsIn(fold(part)).filter((word) => !MINOR.has(word) && !word.startsWith(DEGREE)))
    .filter((words) => words.length >= 2)
    .map((words) => words.map((word) => word[0]).join(""));
}

/** Whole words, so a short form's meaning is found as words of the name ("economics", not inside "econometrics"). */
const asPhrase = (words: readonly string[]) => ` ${words.join(" ")} `;

/**
 * A programme's words: its name's (with the level, short forms and initials it answers to), and those only its full name or its
 * name in the other language has.
 */
interface Words {
  own: readonly string[];
  full: readonly string[];
}

function wordsOf(name: string): string[] {
  const folded = wordsIn(fold(name));
  const words = new Set(folded);
  for (const word of folded) {
    const level = LEVEL[word];
    if (level) words.add(level);
  }
  const phrase = asPhrase(folded);
  for (const [short, meanings] of Object.entries(SHORT_FORMS)) {
    if (meanings.some((meaning) => phrase.includes(asPhrase(wordsIn(fold(meaning)))))) words.add(short);
  }
  for (const letters of initials(name)) words.add(letters);
  return [...words];
}

/** The words a name's subjects have in the other language. */
function otherWordsOf(name: string): string[] {
  const phrase = asPhrase(wordsIn(fold(name)));
  return Object.entries(OTHER_NAMES)
    .filter(([key]) => phrase.includes(asPhrase(wordsIn(fold(key)))))
    .flatMap(([, other]) => wordsIn(fold(other)));
}

const INDEX = new WeakMap<Searched, Words>();

function indexed(programme: Searched): Words {
  let words = INDEX.get(programme);
  if (!words) {
    const own = wordsOf(programme.name);
    const full = [...(programme.official ? wordsOf(programme.official) : []), ...otherWordsOf(programme.name)];
    words = { own, full: full.filter((word) => !own.includes(word)) };
    INDEX.set(programme, words);
  }
  return words;
}

const MIN_INSIDE = 4;

/** A typed word's stem in German compounds, which drop a final "e" ("Geschichte", "Geschichtswissenschaft"). */
const stemOf = (term: string) => (term.length > MIN_INSIDE && term.endsWith("e") ? term.slice(0, -1) : term);

/** How well one typed word finds one of `words`: 3 a whole word, 2 a word's start, 1 inside a word, 0 not at all. */
function wordScore(term: string, words: readonly string[]): number {
  const stem = stemOf(term);
  let best = 0;
  for (const word of words) {
    if (word === term) return 3;
    if (word.startsWith(stem)) best = Math.max(best, 2);
    else if (best === 0 && stem.length >= MIN_INSIDE && !term.startsWith(DEGREE) && word.includes(stem)) best = 1;
  }
  return best;
}

/** A word only the full name or the other language has counts as little as one inside a word: the name the student sees doesn't show it. */
const termScore = (term: string, words: Words) =>
  wordScore(term, words.own) || Math.min(1, wordScore(term, words.full));

/**
 * The main programmes before the subjects of teaching and combined degrees, which a student finds by adding "Lehramt" or
 * "Nebenfach": "Geschichte" shows Geschichtswissenschaft before six Lehramt forms of Geschichte.
 */
function tier(name: string): number {
  if (/^[BM]\.Ed\. Lehramt Gymnasium, Fach /.test(name)) return 1;
  return /^[BM]\.Ed\. |^Nebenfach |^NF /.test(name) ? 2 : 0;
}

const byName = (a: Searched, b: Searched) => {
  const left = foldForSearch(a.name);
  const right = foldForSearch(b.name);
  return a.name.length - b.name.length || (left < right ? -1 : left > right ? 1 : 0);
};

/**
 * The programmes the query finds, best first: main programmes before teaching and combined subjects (`tier`), then most words
 * found whole or from their start, then the shorter name.
 */
export function searchProgrammes(query: string, limit?: number): ProgrammeHits;
export function searchProgrammes<T extends Searched>(
  query: string,
  limit: number,
  programmes: readonly T[],
): ProgrammeHits<T>;
export function searchProgrammes(
  query: string,
  limit = 8,
  programmes: readonly Searched[] = UNIVERSITY_PROGRAMMES,
): ProgrammeHits<Searched> {
  const terms = [...new Set(wordsIn(fold(query)))];
  if (!terms.length) return { hits: [], more: 0 };
  const found: { programme: Searched; tier: number; score: number }[] = [];
  for (const programme of programmes) {
    const words = indexed(programme);
    let score = 0;
    for (const term of terms) {
      const one = termScore(term, words);
      if (one === 0) {
        score = 0;
        break;
      }
      score += one;
    }
    if (score > 0) found.push({ programme, tier: tier(programme.name), score });
  }
  found.sort((a, b) => a.tier - b.tier || b.score - a.score || byName(a.programme, b.programme));
  return { hits: found.slice(0, limit).map((hit) => hit.programme), more: Math.max(0, found.length - limit) };
}
