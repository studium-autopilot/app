/**
 * The ids an assistant names, looked up among one module's chapter rows in the snapshot, so a typo fails during its call instead
 * of being dropped by the app days later: each id resolved as `resolveChapterId` does (`3.2` finds `3/3.2`), those that resolve to
 * the same row counted once, and for those that don't, up to five rows it may have meant: the same number first, then a title
 * that holds the id as a word. Only the problems the answer names (`PROBLEMS_SHOWN`) get suggestions, and each row's title key
 * is made once per lookup: 200 ids that fit nothing cost what five do, not 200 scans of the module's titles.
 */
import {
  resolveChapterId,
  titleKey,
  truncate,
  type AgentPlanChapter,
  type AgentPlanPart,
} from "@studium-autopilot/core";
import { PROBLEMS_SHOWN, type ChapterProblem } from "./planText";

const SUGGESTIONS = 5;
const TITLE_CHARS = 40;

type Row = AgentPlanChapter | AgentPlanPart;

export type ChapterLookup =
  | {
      ok: true;
      understood: string[];
      notUnderstood: string[];
      /** How many of each were already so at the last upload. */
      already: { understood: number; notUnderstood: number };
    }
  | { ok: false; kind: "problems"; problems: ChapterProblem[]; suggestions: string[] }
  /** Two ids that resolve to one row, one ticked and one unticked. */
  | { ok: false; kind: "both"; id: string };

const rowsOf = (chapters: readonly AgentPlanChapter[]): Row[] =>
  chapters.flatMap((chapter) => [chapter, ...(chapter.parts ?? [])]);
const shown = (row: Row) => row.number ?? row.id.slice(row.id.lastIndexOf("/") + 1);
const named = (row: Row) => `${row.id} (${truncate(row.title, TITLE_CHARS)})`;

/** The rows an id that fits none may have meant; an ambiguous id's rows the message names itself. */
function candidates(
  rows: readonly Row[],
  words: () => readonly string[][],
  chapters: readonly AgentPlanChapter[],
  problem: ChapterProblem,
): Row[] {
  if (problem.kind === "ambiguous") return [];
  // Sub-chapters left out: the chapter as a whole is what can be ticked.
  if (problem.kind === "left-out") return chapters.filter((chapter) => chapter.partsLeftOut);
  const segment = problem.id.slice(problem.id.lastIndexOf("/") + 1);
  const head = problem.id.split("/")[0] ?? "";
  const byNumber = rows.filter(
    (row) => shown(row) === segment || shown(row).startsWith(`${segment}.`) || row.id === head,
  );
  const word = titleKey(problem.id);
  const byTitle =
    word.length >= 3 ? rows.filter((_, i) => (words()[i] ?? []).some((part) => part.startsWith(word))) : [];
  return [...byNumber, ...byTitle];
}

function suggestionsFor(chapters: readonly AgentPlanChapter[], problems: readonly ChapterProblem[]): string[] {
  const rows = rowsOf(chapters);
  let titleWords: string[][] | undefined;
  const words = () => (titleWords ??= rows.map((row) => titleKey(row.title).split(" ")));
  const found = new Map<string, string>();
  for (const problem of problems.slice(0, PROBLEMS_SHOWN)) {
    for (const row of candidates(rows, words, chapters, problem)) {
      if (found.size >= SUGGESTIONS) return [...found.values()];
      found.set(row.id, named(row));
    }
  }
  return [...found.values()];
}

export function lookUpChapters(
  chapters: readonly AgentPlanChapter[],
  understood: readonly string[],
  notUnderstood: readonly string[],
): ChapterLookup {
  const problems: ChapterProblem[] = [];
  const resolve = (ids: readonly string[]) => {
    const resolved: string[] = [];
    for (const id of ids) {
      const found = resolveChapterId(chapters, id);
      if (found.kind === "found") {
        if (!resolved.includes(found.id)) resolved.push(found.id);
      } else
        problems.push(
          found.kind === "ambiguous" ? { id, kind: "ambiguous", ids: found.ids } : { id, kind: found.kind },
        );
    }
    return resolved;
  };
  const ticks = resolve(understood);
  const unticks = resolve(notUnderstood);
  if (problems.length)
    return { ok: false, kind: "problems", problems, suggestions: suggestionsFor(chapters, problems) };
  const both = ticks.find((id) => unticks.includes(id));
  if (both !== undefined) return { ok: false, kind: "both", id: both };
  const ticked = new Set(
    rowsOf(chapters)
      .filter((row) => row.understood)
      .map((row) => row.id),
  );
  return {
    ok: true,
    understood: ticks,
    notUnderstood: unticks,
    already: {
      understood: ticks.filter((id) => ticked.has(id)).length,
      notUnderstood: unticks.filter((id) => !ticked.has(id)).length,
    },
  };
}
