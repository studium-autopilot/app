/**
 * The `module` argument: a code in any spelling ("b 110", "B110"), a part of the module's name ("Statistik"), or several of
 * them. An unknown one is an error that names the closest modules, because a filter quietly dropped would answer with
 * everything and look right.
 */
import { titleKey, type AgentSnapshot, type ModuleCode } from "@studium-autopilot/core";
import type { SnapshotLoad } from "../store";
import { agentName } from "../sanitize";
import { ERRORS } from "../text";
import { toolError, type ToolError } from "./result";

const SUGGESTIONS = 5;

export interface Known {
  code: ModuleCode;
  name: string;
  /** In the student's plan, or with a state: preferred among equally close ones. */
  own: boolean;
}

/**
 * The catalog's modules, and codes only the timetable, the dates or a flashcard deck know (another programme's course), so every
 * code a result shows, `study_plan`'s `next` among them, filters.
 */
function knownModules(snapshot: AgentSnapshot): Known[] {
  const known = new Map<ModuleCode, Known>(
    snapshot.modules.map((module) => [
      module.code,
      { code: module.code, name: module.name, own: module.inPlan || module.status !== "open" },
    ]),
  );
  const decks = (snapshot.cards?.decks ?? []).map((deck) => ({ module: deck.module, title: deck.name }));
  for (const row of [...snapshot.lessons, ...snapshot.dates, ...decks]) {
    if (row.module !== undefined && !known.has(row.module))
      known.set(row.module, { code: row.module, name: row.title, own: true });
  }
  return [...known.values()];
}

const compact = (text: string) => text.toUpperCase().replace(/[\s._-]+/g, "");

/**
 * A name as a student's word finds it: `titleKey` with c and k as one letter, so "Mikro" and "Makro" find "Microeconomics II" and
 * "Macroeconomics II" as well as "Mikroökonomik I" (the catalog names some modules in English). The same substitution on both
 * sides keeps every match a plain `titleKey` had.
 */
const nameKey = (text: string) => titleKey(text).replace(/c/g, "k");

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j] as number;
      row[j] = Math.min(above + 1, (row[j - 1] as number) + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length] as number;
}

function closest(word: string, known: readonly Known[]): string[] {
  const code = compact(word);
  const key = nameKey(word);
  const score = (module: Known) => {
    const byCode = distance(code, compact(module.code));
    const words = nameKey(module.name).split(" ");
    const byName = Math.min(...words.map((part) => distance(key, part.slice(0, key.length + 1))));
    return Math.min(byCode, byName + 1) - (module.own ? 0.5 : 0);
  };
  return [...known]
    .map((module) => ({ module, score: score(module) }))
    .sort((a, b) => a.score - b.score || (a.module.code < b.module.code ? -1 : 1))
    .slice(0, SUGGESTIONS)
    .map(({ module }) => `${module.code} (${agentName(module.name)})`);
}

export type ModuleFilter = { ok: true; codes: ReadonlySet<ModuleCode> | null } | { ok: false; error: ToolError };

/** Null codes: no filter. */
export function resolveModules(words: readonly string[], snapshot: AgentSnapshot): ModuleFilter {
  return words.length ? resolveAmong(words, knownModules(snapshot)) : { ok: true, codes: null };
}

/**
 * `words` among the codes a pack names first, without opening the snapshot; a name, or a code the pack doesn't have, is looked up in
 * the snapshot's catalog, as every other tool does.
 */
export async function moduleFilter(
  words: readonly string[],
  codes: readonly ModuleCode[],
  snapshot: () => Promise<SnapshotLoad>,
): Promise<ModuleFilter> {
  if (!words.length) return { ok: true, codes: null };
  const quick = resolveAmong(
    words,
    [...new Set(codes)].map((code) => ({ code, name: code, own: true })),
  );
  if (quick.ok) return quick;
  const load = await snapshot();
  return load.kind === "ok" ? resolveModules(words, load.record.snapshot) : quick;
}

/** `words` among `known` modules. */
export function resolveAmong(words: readonly string[], known: readonly Known[]): ModuleFilter {
  if (!words.length) return { ok: true, codes: null };
  const codes = new Set<ModuleCode>();
  for (const word of words) {
    const exact = known.find((module) => compact(module.code) === compact(word));
    if (exact) {
      codes.add(exact.code);
      continue;
    }
    const key = nameKey(word);
    const named = key.length >= 3 ? known.filter((module) => nameKey(module.name).includes(key)) : [];
    const preferred = named.some((module) => module.own) ? named.filter((module) => module.own) : named;
    if (!preferred.length)
      return { ok: false, error: toolError("unknown_module", ERRORS.unknownModule(word, closest(word, known))) };
    for (const module of preferred) codes.add(module.code);
  }
  return { ok: true, codes };
}

export const matches = (codes: ReadonlySet<ModuleCode> | null, module: ModuleCode | undefined) =>
  codes === null || (module !== undefined && codes.has(module));

export function moduleNames(snapshot: AgentSnapshot): (code: ModuleCode | undefined) => string | undefined {
  const names = new Map(snapshot.modules.map((module) => [module.code, module.name]));
  return (code) => (code === undefined ? undefined : names.get(code));
}
