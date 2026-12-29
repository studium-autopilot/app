/**
 * Test support for the plan inbox, imported only by tests: a plan inbox in memory that keeps the store's rules, the real writer
 * over it for the test handler's link and grant, and invented chapter rows in the snapshot's shape (none of it what the demo app
 * shows). Not part of the API.
 */
import {
  AGENT_PLAN_MODULE_ROWS,
  AGENT_PLAN_ROWS,
  agentChapterRows,
  type AgentDeck,
  type AgentPlanModule,
  type AgentSnapshot,
  type Clock,
  type ModuleCode,
  type PlanRowsModule,
} from "@studium-autopilot/core";
import { PLAN_QUEUE } from "../client/contract";
import type { Platform } from "../crypto";
import type { PlanInboxStore, PlanRecord } from "../store";
import { nodePlatform, TEST_APP_PARTS, TEST_GRANT, TEST_KEY, TEST_LINK, withAppParts } from "../testing";
import { planWriter } from "./planStore";

/**
 * A plan inbox in memory with the store's rules (the grant live, `perDay` writes a day, `maxEntries` and `maxBytes` waiting); there
 * are no acknowledgements here, so it lists every change. `calls` counts what was asked of it; `grant.live` ends the grant.
 */
export function memoryPlanInbox() {
  const entries: PlanRecord[] = [];
  const days = new Map<string, { day: string; sent: number }>();
  const calls = { state: 0, put: 0 };
  const grant = { live: true };
  const sentOn = (linkId: string, day: string) => (days.get(linkId)?.day === day ? (days.get(linkId)?.sent ?? 0) : 0);
  const waiting = (linkId: string, now: number) =>
    entries.filter((entry) => entry.linkId === linkId && entry.expiresAt > now);
  const entry = ({ id, grantId, sentAt, expiresAt }: PlanRecord) => ({ id, grantId, sentAt, expiresAt });
  const store: PlanInboxStore = {
    async state(linkId, grantId, day, now) {
      calls.state++;
      const live = waiting(linkId, now);
      const own = live.filter((one) => one.grantId === grantId).at(-1);
      return {
        own: own ? { ...entry(own), sealed: own.sealed } : null,
        waiting: live.length,
        bytes: live.reduce((sum, one) => sum + one.sealed.length, 0),
        sentToday: sentOn(linkId, day),
        grantLive: grant.live,
      };
    },
    async put(change, rules) {
      calls.put++;
      const live = waiting(change.linkId, rules.now);
      const bytes = live.reduce((sum, one) => sum + one.sealed.length, change.sealed.length);
      if (
        !grant.live ||
        sentOn(change.linkId, rules.day) >= rules.perDay ||
        live.length + 1 > rules.maxEntries ||
        bytes > rules.maxBytes
      )
        return false;
      entries.push(change);
      days.set(change.linkId, { day: rules.day, sent: sentOn(change.linkId, rules.day) + 1 });
      return true;
    },
    listed: async (linkId, now, caps) =>
      waiting(linkId, now)
        .filter((one) => one.sealed.length <= caps.each && (caps.cards || !one.cards) && (caps.pages || !one.pages))
        .slice(0, caps.entries)
        .map(entry),
    served: async (id, linkId, now) => waiting(linkId, now).find((one) => one.id === id) ?? null,
    async remove(id, linkId) {
      const at = entries.findIndex((one) => one.id === id && one.linkId === linkId);
      return at >= 0 && entries.splice(at, 1).length === 1;
    },
    async deleteExpired(now) {
      const expired = entries.filter((one) => one.expiresAt <= now);
      for (const one of expired) entries.splice(entries.indexOf(one), 1);
      return expired.length;
    },
  };
  return { store, entries, calls, grant };
}

/** The real writer over `plans` (a fresh inbox by default), for the test handler's link and grant. */
export const testPlanWriter = (
  clock: Clock,
  plans: PlanInboxStore = memoryPlanInbox().store,
  grantId = TEST_GRANT,
  platform = nodePlatform(),
  caps = PLAN_QUEUE,
) => planWriter({ plans, platform, clock, key: TEST_KEY, linkId: TEST_LINK, grantId, caps });

/**
 * Node's platform with its random bytes drawn from a fixed sequence (a Lehmer generator), so ids, IVs and sealed bytes repeat
 * from run to run: a test that searches them for short plaintext can't fail by chance.
 */
export function seededPlatform(seed = 1): Platform {
  const node = nodePlatform();
  let state = seed;
  const randomBytes = (length: number) =>
    Uint8Array.from({ length }, () => (state = (state * 48_271) % 2_147_483_647) & 0xff);
  return { ...node, crypto: { ...node.crypto, randomBytes } };
}

const S100: AgentPlanModule = {
  ...(TEST_APP_PARTS.plan?.modules[0] as AgentPlanModule),
  semester: "WS 2026/27",
  target: "2027-01-29",
  exam: "2027-02-10",
  examEstimated: true,
  progress: 0.4166666666666667,
  expected: 0.35714285714285715,
  chapterList: [
    { id: "1", title: "Testkapitel 1", understood: true },
    { id: "2", title: "Testkapitel 2", understood: true },
    {
      id: "3",
      title: "Testkapitel 3",
      parts: [
        { id: "3/3.1", title: "Testabschnitt Elastizität", understood: true },
        { id: "3/3.2", title: "Testabschnitt Nachfrage" },
        { id: "3/3.3", title: "Testabschnitt Angebot" },
      ],
    },
    { id: "4", title: "Testkapitel 4" },
    { id: "5", title: "Testkapitel 5" },
    { id: "6", title: "Testkapitel 6" },
    { id: "7", title: "Testkapitel 7" },
    { id: "8", title: "Testkapitel 8", partsLeftOut: 3 },
  ],
};

/** An own list: random ids, the numbers the student sees beside them. */
const B180: AgentPlanModule = {
  ...(TEST_APP_PARTS.plan?.modules[1] as AgentPlanModule),
  semester: "WS 2026/27",
  target: "2027-02-01",
  exam: "2027-02-15",
  examEstimated: false,
  progress: 0.25,
  expected: 0.5,
  chapterList: [
    {
      id: "k7f3",
      number: "1",
      title: "Testkapitel I",
      understood: true,
      parts: [{ id: "k7f3/p2x9", number: "1.1", title: "Testteil I.1", understood: true }],
    },
    { id: "m4q8", number: "2", title: "Testkapitel II" },
    { id: "r2d5", number: "3", title: "Testkapitel III" },
    { id: "t9w1", number: "4", title: "Testkapitel IV" },
  ],
};

/** `snapshot` with the invented app parts, their modules carrying chapter rows and the share as an app at consent 3 uploads them. */
export function withPlanRows(snapshot: AgentSnapshot): AgentSnapshot {
  const parts = withAppParts(snapshot);
  return {
    ...parts,
    plan: {
      ...(parts.plan as NonNullable<AgentSnapshot["plan"]>),
      modules: [S100, B180],
      settings: { share: null, used: 70 },
    },
  };
}

/**
 * A module's chapter list at the caps (`code` must be in the catalog for `module` to name it): `AGENT_PLAN_MODULE_ROWS` rows,
 * chapters of four sub-chapters, own-list ids drawn from a sequence seeded by the code, numbers by place, and titles longer than
 * `AGENT_PLAN_TITLE_CHARS`, so the snapshot cuts each.
 */
export function worstRowsModule(code: ModuleCode): PlanRowsModule {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let state = [...code].reduce((sum, char) => Math.imul(sum, 31) + char.charCodeAt(0), 7919) >>> 0;
  const next = () => ((state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0), state >>> 8);
  const id = () => `${chars[next() % 26]}${Array.from({ length: 3 }, () => chars[next() % 36]).join("")}`;
  const title = (n: number) => `Testkapitel ${n} über Elastizitäten, Nachfrage und Angebot im Wettbewerb und Monopol`;
  const key = (row: string) => `${code}:WS 2026/27:${row}`;
  const parts = 4;
  const chapters = AGENT_PLAN_MODULE_ROWS / (parts + 1);
  if (!Number.isInteger(chapters))
    throw new Error(`${AGENT_PLAN_MODULE_ROWS} rows don't make chapters of ${parts} sub-chapters`);
  return {
    moduleCode: code,
    semester: "WS 2026/27",
    chapters: Array.from({ length: chapters }, (_, i) => {
      const chapter = id();
      const sub = Array.from({ length: parts }, (_, j) => ({
        key: key(`${chapter}/${id()}`),
        number: `${i + 1}.${j + 1}`,
        title: title(i * 10 + j),
      }));
      return { key: key(chapter), number: `${i + 1}`, title: title(i), parts: sub };
    }),
  };
}

/** The plan's modules for `lists` as the app builds them, with at most `rows` chapter rows among them (`agentChapterRows`). */
export function plannedModules(lists: readonly PlanRowsModule[], rows = AGENT_PLAN_ROWS): AgentPlanModule[] {
  const built = agentChapterRows(lists, new Set(), rows);
  return lists.map((list, i) => ({
    code: list.moduleCode,
    chapters: list.chapters.length,
    understood: 0,
    thisWeek: 3,
    status: "behind",
    next: [],
    semester: list.semester,
    target: "2027-01-29",
    exam: "2027-02-10",
    examEstimated: false,
    progress: 0.1,
    expected: 0.4,
    ...(built[i] ?? { chaptersLeftOut: true }),
  }));
}

/** One module at the caps, all its rows in the snapshot. */
export function worstPlanModule(code: ModuleCode): AgentPlanModule {
  const planned = plannedModules([worstRowsModule(code)])[0] as AgentPlanModule;
  const rowCount = (planned.chapterList ?? []).reduce((sum, chapter) => sum + 1 + (chapter.parts?.length ?? 0), 0);
  if (rowCount !== AGENT_PLAN_MODULE_ROWS) throw new Error(`${rowCount} rows`);
  return planned;
}

export const statsDeck = (i: number, module: ModuleCode): AgentDeck => ({
  name: `Stapel ${i}`,
  module,
  due: 30,
  stats: {
    cards: { new: 120, learning: 14, young: 310, mature: 870, suspended: 12, paused: 0 },
    ratings: { days7: { total: 412, correct: 371 }, days30: { total: 1630, correct: 1402 } },
    recall: { total: 1203, correct: 1088 },
    leeches: 7,
    lastDay: "2026-11-16",
  },
});
