/**
 * The model of the Lernplan-change check (`appStore.planChangesModel*.test.ts`): random scenarios of changes an assistant sends,
 * the student's own edits, fetches that fail once, a connection confirmed late, Rückgängig, over B110's chapters 1–3 (1: 1.1–1.3,
 * 2: 2.1–2.2, 3: none) and the share; and the reference they are checked against.
 *
 * The reference applies everything in time order by core's rules: a change at its `sent`, the student's act at its time as the
 * writes it stored (what the student decided on the plan they saw). A change of the connection confirmed late, sent before one
 * the app applied while it waited, goes in at the time it was applied, item by item, and leaves an item whole when anything the
 * item decides was written after the change was sent (docs/learning.md › Changes from an AI assistant). Every other change goes
 * in at `sent`, so a change the app applies out of order shows.
 *
 * One place where the app can't follow time order, and the reference follows the app: a sub-chapter untick rewrote the other
 * sub-chapters only when its chapter was ticked at `sent`; when the student wrote that chapter between `sent` and when the app
 * applied the change, the app no longer knows what it was (a row keeps only its last value), so it unticks the sub-chapter alone.
 */
import { understoodGroup, type UnderstoodChapter } from "@studium-autopilot/core";
import { NOON } from "./connectorStore";

export const SEM = "WS 2026/27";
export const K = (id: string) => `B110:${SEM}:${id}`;
export const CHAPTERS: UnderstoodChapter[] = [
  { key: K("1"), parts: ["1.1", "1.2", "1.3"].map((p) => ({ key: K(`1/${p}`) })) },
  { key: K("2"), parts: ["2.1", "2.2"].map((p) => ({ key: K(`2/${p}`) })) },
  { key: K("3"), parts: [] },
];
const IDS = ["1", "2", "3", "1/1.1", "1/1.2", "1/1.3", "2/2.1", "2/2.2"];
export const KEYS = IDS.map(K);
export const SLOT = 10 * 60_000;
export const SLOTS = 10;
export const T = (slot: number) => NOON + slot * SLOT;
export const short = (key: string) => key.slice(SEM.length + 6);

/** mulberry32: the same scenario for the same seed, on every machine. */
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n: number) => Math.floor(next() * n), pick: <X>(xs: readonly X[]) => xs[Math.floor(next() * xs.length)]! };
}

/**
 * `conn` B is chatgpt.com, which the student confirms at `confirmAt` when the scenario is `late`; A is claude.ai, confirmed. A
 * change is listed `delay` slots after it was sent, never before an older one (the server lists all it has); `fail` loses its
 * first fetch.
 */
export type Ev =
  | { kind: "change"; slot: number; id: string; conn: "A" | "B"; asks: [string, boolean][]; share?: number; delay: number; fail: boolean }
  | { kind: "understood"; slot: number; id: string }
  | { kind: "heute"; slot: number; id: string }
  | { kind: "share"; slot: number; value: number | null }
  | { kind: "other"; slot: number }
  | { kind: "undo"; slot: number };
export type ChangeEv = Extract<Ev, { kind: "change" }>;
export interface Scenario {
  late: boolean;
  confirmAt: number;
  events: Ev[];
  refresh: number[];
}

/** A random scenario; `ticksOnly` leaves out the share, so every change and edit is about ticks. */
export function generate(seed: number, ticksOnly = false): Scenario {
  const r = rng(seed);
  const late = r.next() < 0.4;
  const slots = Array.from({ length: SLOTS }, (_, i) => i + 1).sort(() => r.next() - 0.5);
  const events: Ev[] = [];
  const nChanges = 2 + r.int(3);
  const nStudent = r.int(4);
  for (let i = 0; i < nChanges; i++) {
    const asks: [string, boolean][] = [];
    const nAsk = r.int(3);
    for (let j = 0; j < nAsk; j++) {
      const id = r.pick(IDS);
      const done = r.next() < 0.5;
      if (!asks.some(([a]) => a === id)) asks.push([id, done]);
    }
    if (ticksOnly && !asks.length) asks.push([r.pick(IDS), r.next() < 0.5]);
    const withShare = !ticksOnly && (asks.length === 0 || r.next() < 0.4);
    const id = `plan${String.fromCharCode(65 + i)}`.padEnd(22, "0");
    // Drawn in this order (slot, connection, share, delay, failure), so a seed is the same scenario as in the review's runs.
    const slot = slots.pop()!;
    const conn = late && r.next() < 0.4 ? "B" : "A";
    const share = withShare ? { share: r.pick([60, 70, 80]) } : {};
    events.push({ kind: "change", slot, id, conn, asks, ...share, delay: r.int(4), fail: r.next() < 0.25 });
  }
  for (let i = 0; i < nStudent; i++) {
    const x = r.next();
    const slot = slots.pop()!;
    if (x < 0.55 || (x >= 0.7 && ticksOnly)) events.push({ kind: "understood", slot, id: r.pick(IDS) });
    else if (x < 0.7) events.push({ kind: "heute", slot, id: r.pick(IDS) });
    else if (x < 0.9) events.push({ kind: "share", slot, value: r.pick([60, 70, 80, null]) });
    else events.push({ kind: "other", slot });
  }
  if (r.next() < 0.3) events.push({ kind: "undo", slot: slots.pop()! });
  const refresh = Array.from({ length: SLOTS }, (_, i) => i + 1).filter(() => r.next() < 0.6);
  return { late, confirmAt: 1 + r.int(SLOTS + 1), events: events.sort((a, b) => a.slot - b.slot), refresh };
}

export const show = (s: Scenario) =>
  [
    `late=${s.late} confirmAt=${s.confirmAt} refresh=[${s.refresh}]`,
    ...s.events.map(({ kind, slot, ...rest }) => `  t${slot} ${kind} ${JSON.stringify(rest)}`),
  ].join("\n");

/** When each change is listed: `delay` slots after it was sent, but never before an older change. */
export function listings(events: readonly Ev[]): Map<string, number> {
  const at = new Map<string, number>();
  let latest = 0;
  for (const ev of events) if (ev.kind === "change") at.set(ev.id, (latest = Math.max(latest, ev.slot + ev.delay)));
  return at;
}

/** The reference's state: the stored ticks, when each key was last written, and the share with its time. */
export interface Ref {
  ticked: Set<string>;
  at: Map<string, number>;
  share: number | null;
  shareAt: number;
}

export type Write = { key: string; done: boolean };

/** Writes stored at `t`. */
export function write(ref: Ref, writes: readonly Write[], t: number): void {
  for (const w of writes) {
    if (w.done) ref.ticked.add(w.key);
    else ref.ticked.delete(w.key);
    ref.at.set(w.key, t);
  }
}

/**
 * A change by core's rules, item by item (chapters first); `late` leaves an item whole when anything it decides is newer.
 * `before` are the keys the student wrote after it was sent and before the app applied it.
 */
export function change(ref: Ref, ev: ChangeEv, sent: number, late: boolean, before: ReadonlySet<string> = new Set()): void {
  const asks = ev.asks.map(([id, done]) => ({ key: K(id), done }));
  const chapters = new Set(CHAPTERS.map((c) => c.key));
  for (const item of [...asks.filter((a) => chapters.has(a.key)), ...asks.filter((a) => !chapters.has(a.key))]) {
    const group = understoodGroup(CHAPTERS, ref.ticked, item.key, item.done);
    if (group.kind !== "writes") continue;
    if (late && group.writes.some((w) => (ref.at.get(w.key) ?? 0) > sent)) continue;
    const parent = CHAPTERS.find((c) => c.parts.some((p) => p.key === item.key));
    const lost = !late && !item.done && parent && before.has(parent.key) && !asks.some((a) => a.key === parent.key);
    write(ref, lost ? [{ key: item.key, done: false }] : group.writes, sent);
  }
  if (ev.share === undefined || (late && ref.shareAt > sent)) return;
  ref.share = ev.share;
  ref.shareAt = sent;
}

/** What the plan shows of each key: a chapter is done ticked or with all its sub-chapters, a sub-chapter ticked or its chapter. */
export const shown = (ticked: ReadonlySet<string>) =>
  CHAPTERS.flatMap((c) => [
    ticked.has(c.key) || (c.parts.length > 0 && c.parts.every((p) => ticked.has(p.key))),
    ...c.parts.map((p) => ticked.has(c.key) || ticked.has(p.key)),
  ]);
