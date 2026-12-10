/// <reference types="vite/client" />
/**
 * The size ladder of the plan's chapter rows (`AGENT_PLAN_ROWS` in core), measured: what a snapshot seals to with its rows at
 * each rung, against `AGENT_PLAN_SEALED_BYTES` (59,000 bytes, 2 KB under 60 KB and so well inside the server's 64 KB,
 * `MAX_SNAPSHOT_BYTES`; past that the app's whole upload fails, not just the rows). The ladder promises no rung but the last;
 * these say which rung a student gets.
 * - The worst snapshot still keeps rows: the plan's worst case of 150 KB of JSON (the demo student's snapshot, its lessons and
 *   dates repeated) with every text redrawn from the demo's own words, 150 decks with statistics of their own and 80-character
 *   names from a large vocabulary (8,000 distinct made-up words of German syllables from a fixed seed, which gzip can't
 *   shrink the way it shrinks the demo's words, and shrinks less than real prose), and own lists at the caps (modules of
 *   `AGENT_PLAN_MODULE_ROWS`, own-list ids with their numbers) whose 60-character titles compress as badly as text a student
 *   types can: Greek letters and mathematical signs drawn at random.
 * - A student as most are keeps every row of the top rung: the demo student's snapshot with a few decks, the demo's central
 *   chapter lists, and as many more lists of their shape (titles redrawn from the central lists' own words) as fill 800 rows.
 */
import { describe, expect, it } from "vitest";
import {
  AGENT_PLAN_MODULE_ROWS,
  AGENT_PLAN_ROWS,
  AGENT_PLAN_SEALED_BYTES,
  agentChapterRows,
  fitChapterRows,
  parseAgentSnapshot,
  type AgentDeck,
  type AgentPlan,
  type AgentPlanModule,
  type AgentSnapshot,
  type ChapterKey,
  type PlanRowsModule,
} from "@studium-autopilot/core";
import kapitel from "../../demo/data/central-v1/kapitel.json?raw";
import { sealSnapshot } from "./snapshotBlob";
import { demoSnapshotAt, nodePlatform, TEST_KEY, TEST_LINK, withAppParts } from "./testing";
import { utf8Length } from "./tools/result";

const WORST_JSON = 150 * 1024;
const TITLE_WORDS = 8_000;

/** A fixed sequence, so the measurement is the same on every run. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const next = random(20261124);

/** The parts of a syllable, onset + vowel + coda; an empty onset or coda leaves it out. */
const ONSETS = ["", ..."b bl br ch d dr f fl fr g gl gr h j k kl kr l m n p pf pl pr qu r s sch schl schw sp st str t th tr v w z zw".split(" ")];
const VOWELS = "a e i o u ä ö ü au ei eu ie y".split(" ");
const CODAS = ["", "", ..."b ch ck d f ft g k l ld m n nd ng nk nt p r rn rt s ß st t tz x".split(" ")];

/**
 * `TITLE_WORDS` distinct made-up words of one to three syllables, some capitalised as German nouns are. Generated, not read from
 * the repo's prose, so trimming a doc can't shrink the vocabulary; their own seed keeps them the same whatever else the test draws.
 */
function vocabulary(): string[] {
  const draw = random(20261201);
  const from = (parts: readonly string[]) => parts[Math.floor(draw() * parts.length)]!;
  const words = new Set<string>();
  while (words.size < TITLE_WORDS) {
    const syllables = 1 + Math.floor(draw() * 3);
    const word = Array.from({ length: syllables }, () => from(ONSETS) + from(VOWELS) + from(CODAS)).join("");
    if (word.length >= 3) words.add(draw() < 0.3 ? word[0]!.toUpperCase() + word.slice(1) : word);
  }
  return [...words];
}

const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;

/** Words drawn from `pool` until the text has at least `length` characters, then cut to it. */
const redraw = (pool: readonly string[], length: number) => {
  let text = "";
  while (text.length < length) text += (text ? " " : "") + pick(pool);
  return text.slice(0, length);
};

/** The fields that hold free text; ids, dates, codes and kinds keep their form so the snapshot still reads. */
const TEXT = new Set(["title", "name", "room", "place", "info", "text", "excerpt", "folder", "course", "group", "link", "next"]);
const wordsOf = (text: string) => text.split(/[\s,;:()/„“"–-]+/).filter((word) => word.length > 1);

/** The strings under `keys`, anywhere in `value`. */
function texts(value: unknown, keys: ReadonlySet<string>, key = "", found: string[] = []): string[] {
  if (typeof value === "string" && keys.has(key)) found.push(value);
  else if (Array.isArray(value)) for (const item of value) texts(item, keys, key, found);
  else if (typeof value === "object" && value !== null) for (const [inner, item] of Object.entries(value)) texts(item, keys, inner, found);
  return found;
}

function redrawn<T>(value: T, pool: readonly string[], key = ""): T {
  if (typeof value === "string") return (TEXT.has(key) ? redraw(pool, value.length) : value) as T;
  if (Array.isArray(value)) return value.map((item) => redrawn(item, pool, key)) as T;
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([inner, item]) => [inner, redrawn(item, pool, inner)])) as T;
  }
  return value;
}

/** The bench's 150 KB: lessons and dates repeated until the JSON is that long. */
function inflate(snapshot: AgentSnapshot, bytes: number): AgentSnapshot {
  let grown = snapshot;
  for (let copy = 1; utf8Length(JSON.stringify(grown)) < bytes; copy++) {
    grown = {
      ...grown,
      lessons: [...grown.lessons, ...snapshot.lessons.map((lesson) => ({ ...lesson, title: `${lesson.title} (${copy})` }))],
      dates: [...grown.dates, ...snapshot.dates.map((row) => ({ ...row, id: `${row.id}-${copy}` }))],
    };
  }
  return grown;
}

const ownId = () => `${pick([..."abcdefghijklmnopqrstuvwxyz"])}${Array.from({ length: 4 }, () => pick([..."abcdefghijklmnopqrstuvwxyz0123456789"])).join("")}`;

/** `length` characters drawn at random from `alphabet`. */
const letters = (alphabet: string, length: number) => Array.from({ length }, () => pick([...alphabet])).join("");
/** Greek letters, mathematical signs and spaces: two or three UTF-8 bytes a character, in no order gzip can use. */
const SYMBOLS = "αβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ∑∏∫∂∇√∞≈≠≡≤≥±×÷∈∉⊂⊆∪∩∀∃→⇒⇔ ";

/** Own lists at the caps: 40 chapters of 4 sub-chapters, 200 rows a module, random ids, numbers by place, `title()` titles. */
function ownModules(count: number, title: () => string): PlanRowsModule[] {
  return Array.from({ length: count }, (_, m) => {
    const moduleCode = `E10${m}`;
    const semester = "WS 2026/27";
    const key = (id: string) => `${moduleCode}:${semester}:${id}`;
    return {
      moduleCode,
      semester,
      chapters: Array.from({ length: 40 }, (_, i) => {
        const id = ownId();
        return {
          key: key(id),
          number: `${i + 1}`,
          title: title(),
          parts: Array.from({ length: 4 }, (_, j) => ({ key: key(`${id}/${ownId()}`), number: `${i + 1}.${j + 1}`, title: title() })),
        };
      }),
    };
  });
}

/** A count up to `max`, each deck its own. */
const count = (max: number) => Math.floor(next() * max);

/**
 * A deck with a name and numbers of its own: up to about 1,000 cards (a large deck; 150 of them are 75,000 cards, more than any
 * student keeps) and the ratings a daily learner gives them.
 */
const deck = (words: readonly string[], nameChars = 40): AgentDeck => {
  const ratings = (max: number) => {
    const total = count(max);
    return { total, correct: Math.floor(total * next()) };
  };
  return {
    name: redraw(words, nameChars),
    module: `E1${count(90) + 10}`,
    due: count(150),
    stats: {
      cards: { new: count(250), learning: count(40), young: count(300), mature: count(400), suspended: count(30), paused: count(2) * count(500) },
      ratings: { days7: ratings(500), days30: ratings(2000) },
      recall: ratings(1500),
      leeches: count(30),
      lastDay: `2026-11-${String(count(16) + 1).padStart(2, "0")}`,
    },
  };
};

interface CentralList {
  code: string;
  semester: string;
  kapitel: { nr: string; titel: string; teile?: { nr: string; titel: string }[] }[];
}

/** The demo's central chapter lists (`kapitel.json`) as the plan reads them. */
function centralModules(): PlanRowsModule[] {
  return (JSON.parse(kapitel) as { module: CentralList[] }).module.map((list) => {
    const key = (id: string) => `${list.code}:${list.semester}:${id}`;
    return {
      moduleCode: list.code,
      semester: list.semester,
      chapters: list.kapitel.map((chapter) => ({
        key: key(chapter.nr),
        number: chapter.nr,
        title: chapter.titel,
        parts: (chapter.teile ?? []).map((part) => ({ key: key(`${chapter.nr}/${part.nr}`), number: part.nr, title: part.titel })),
      })),
    };
  });
}

/** A list of `list`'s shape for another module, each title redrawn from `words` at its own length. */
const likeList = (list: PlanRowsModule, moduleCode: string, words: readonly string[]): PlanRowsModule => ({
  moduleCode,
  semester: list.semester,
  chapters: list.chapters.map((chapter) => ({
    key: chapter.key.replace(`${list.moduleCode}:`, `${moduleCode}:`),
    number: chapter.number,
    title: redraw(words, chapter.title.length),
    parts: chapter.parts.map((part) => ({ key: part.key.replace(`${list.moduleCode}:`, `${moduleCode}:`), number: part.number, title: redraw(words, part.title.length) })),
  })),
});

const rowsOf = (plan: AgentPlan | null) =>
  (plan?.modules ?? []).reduce((sum, m) => sum + (m.chapterList ?? []).reduce((n, c) => n + 1 + (c.parts?.length ?? 0), 0), 0);
const someTicked = (modules: readonly PlanRowsModule[]): Set<ChapterKey> =>
  new Set(modules.flatMap((m) => m.chapters.flatMap((c) => [c.key, ...c.parts.map((p) => p.key)])).filter(() => next() < 0.5));

/** `base` with the modules' rows at a rung's budget, as the app builds the snapshot for each rung. */
function withRows(base: AgentSnapshot, modules: readonly PlanRowsModule[], ticked: ReadonlySet<ChapterKey>, rows: number): AgentSnapshot {
  const built = agentChapterRows(modules, ticked, rows);
  const planModules: AgentPlanModule[] = modules.map((m, i) => ({
    ...base.plan!.modules[0]!,
    code: m.moduleCode,
    chapters: m.chapters.length,
    semester: m.semester,
    target: "2027-01-24",
    exam: "2027-02-10",
    examEstimated: true,
    progress: 0.4166666666666667,
    expected: 0.3571428571428571,
    ...built[i]!,
  }));
  return { ...base, plan: { ...base.plan!, modules: planModules, settings: { share: null, used: 70 } } };
}

/** Climbs the ladder over `base` and `modules`, keeping what each rung sealed to. */
async function ladder(base: AgentSnapshot, modules: readonly PlanRowsModule[]) {
  const ticked = someTicked(modules);
  const rungs: { rows: number; sealed: number }[] = [];
  const fit = await fitChapterRows(
    (rows) => withRows(base, modules, ticked, rows),
    async (snapshot) => {
      const sealed = await sealSnapshot(nodePlatform(), TEST_KEY, TEST_LINK, snapshot);
      rungs.push({ rows: rowsOf(snapshot.plan), sealed: sealed.length });
      return sealed;
    },
  );
  expect(parseAgentSnapshot(JSON.parse(JSON.stringify(fit.built)))).toMatchObject({ kind: "ok" });
  return { ...fit, rungs, json: utf8Length(JSON.stringify(fit.built)) };
}

// Each rung builds and seals a snapshot of up to ~120 KB: 25-80 ms alone, but seconds when the PC runs several test suites at once.
const SEALING_MS = 60_000;

describe("the plan's chapter rows on the size ladder", () => {
  it("keep some for the worst snapshot: 150 decks with long names, titles of symbols", async () => {
    const demo = withAppParts(await demoSnapshotAt());
    const pool = [...new Set(texts(demo, TEXT).flatMap(wordsOf))];
    const vocabularyWords = vocabulary();
    expect(vocabularyWords).toHaveLength(TITLE_WORDS);
    const modules = ownModules(Math.ceil(AGENT_PLAN_ROWS / AGENT_PLAN_MODULE_ROWS), () => letters(SYMBOLS, 60));
    const inflated = redrawn(inflate(demo, WORST_JSON), pool);
    const decks = Array.from({ length: 150 }, () => deck(vocabularyWords, 80));
    const base: AgentSnapshot = { ...inflated, cards: { ...inflated.cards!, decks } };

    const fit = await ladder(base, modules);
    const report = JSON.stringify({ rungs: fit.rungs, json: fit.json });
    expect(fit.rungs[0]!.sealed, report).toBeGreaterThan(AGENT_PLAN_SEALED_BYTES);
    expect(fit.rows, report).toBeGreaterThan(0);
    expect(fit.sealed.length, report).toBeLessThanOrEqual(AGENT_PLAN_SEALED_BYTES);
  }, SEALING_MS);

  it("keep all 800 for a student with a few decks and central lists, under 59,000 bytes", async () => {
    const demo = withAppParts(await demoSnapshotAt());
    const pool = [...new Set(texts(demo, TEXT).flatMap(wordsOf))];
    const central = centralModules();
    const words = [...new Set(central.flatMap((m) => m.chapters.flatMap((c) => [c.title, ...c.parts.map((p) => p.title)])).flatMap(wordsOf))];
    const modules = [...central];
    for (let n = 0; modules.reduce((sum, m) => sum + Math.min(AGENT_PLAN_MODULE_ROWS, m.chapters.reduce((k, c) => k + 1 + c.parts.length, 0)), 0) < AGENT_PLAN_ROWS; n++) {
      modules.push(likeList(central[n % central.length]!, `W${100 + n}`, words));
    }
    const base: AgentSnapshot = { ...demo, cards: { ...demo.cards!, decks: Array.from({ length: 5 }, () => deck(pool)) } };

    const demoOnly = await ladder(base, central);
    const fit = await ladder(base, modules);
    const report = JSON.stringify({ demoLists: demoOnly.rungs, filled: fit.rungs, json: fit.json });
    expect(demoOnly.rows, report).toBe(AGENT_PLAN_ROWS);
    expect(fit.rows, report).toBe(AGENT_PLAN_ROWS);
    expect(fit.rungs, report).toHaveLength(1);
    // Short of 800 by less than the most sub-chapters a chapter has: the last module's last chapters lose theirs at once.
    const mostParts = Math.max(...modules.flatMap((m) => m.chapters.map((c) => c.parts.length)));
    expect(AGENT_PLAN_ROWS - fit.rungs[0]!.rows).toBeLessThan(mostParts);
    expect(fit.sealed.length, report).toBeLessThanOrEqual(AGENT_PLAN_SEALED_BYTES);
  }, SEALING_MS);
});
