/**
 * A change a linked assistant sent, applied on this device, and the way back. One transaction reads the ticks and the settings as
 * stored, writes what the change makes of them (`planOutcome.ts`), deletes the decks it names as the student's Löschen does
 * (`deckDeletes.ts`), changes the cards it names (`cardChanges.ts`), adds its new deck (`sentDecks.ts`) or saves its page (`boardChanges.ts`), keeps a record for the
 * line with Rückgängig, and marks the change done (`ConnectorValues.planDone`), so a kill keeps all of it or none and a change is applied once. What it
 * writes counts from when it was sent (`Written`). Heute's record (`planDay`) is never touched: an assistant's tick is not
 * "learnt today".
 */
import {
  catalogModule,
  DEFAULT_PLAN_SETTINGS,
  normalizePlanSettings,
  planLists,
  type PlanSettings,
} from "@studium-autopilot/core";
import { loadDeviceValue, NO_CONNECTOR, saveDeviceValues, type ConnectorValues } from "../data/deviceRepo";
import {
  byStudent,
  loadUserState,
  putTick,
  putUserSetting,
  storedPlanSettings,
  storedTicks,
  weighed,
  type TickWrite,
  type Written,
} from "../data/userRepo";
import { storedDecks, storedNotes } from "../data/learningRepo";
import { orderOf, shownChanges, type AssistantChange, type UndoOutcome } from "../state/assistantChanges";
import { applyBoard, undoBoards, type BoardOutcome } from "./boardChanges";
import { applyCards, type CardsOutcome } from "./cardChanges";
import { undoCards } from "./cardUndo";
import { deleteNamedDecks, restoreDecks } from "./deckDeletes";
import { keepTicks } from "./planActions";
import { asWritten, planOutcome, shareOf, type ReceivedChange, type StoredPlan } from "./planOutcome";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
import { addSentDeck, deckCards, deckModule } from "./sentDecks";

export type { ReceivedChange } from "./planOutcome";

const records = (db: Runtime["db"]) => loadDeviceValue(db, "assistantChanges", [] as readonly AssistantChange[]);

/** The settings as stored, or as the app reads them (`loadUserState`: an old row of daily minutes), or the defaults. */
async function storedState(tx: Runtime["db"]): Promise<StoredPlan> {
  const plan = await storedPlanSettings(tx);
  return {
    ticks: await storedTicks(tx),
    // Without a settings row, the minutes of the one number stored before 09.11.2026 (`loadUserState`), as `setPlanSettings` reads.
    settings: plan.settings ?? (await loadUserState(tx)).planSettings ?? DEFAULT_PLAN_SETTINGS,
    settingsWritten: plan.written,
  };
}

/**
 * Applies `received` and stores its done mark (`done`, set in memory before by the caller) onto the connector's value as stored,
 * in one transaction: a write of the value that queued meanwhile isn't undone. `done` as a value gives only its marks (`planDone`,
 * `appliedAt`, `appliedSent`). Returns whether anything of the student's plan or cards changed.
 */
export async function applyPlanChange(
  rt: Runtime,
  received: ReceivedChange,
  done: ConnectorValues | ((stored: ConnectorValues) => ConnectorValues),
): Promise<boolean> {
  const mark =
    typeof done === "function"
      ? done
      : (stored: ConnectorValues): ConnectorValues => ({
          ...stored,
          planDone: done.planDone,
          appliedAt: done.appliedAt,
          appliedSent: done.appliedSent,
        });
  // The clock passes the time the change was sent (within the skew cap): a later edit of the student's, here or on a device that
  // merges these rows, then counts from after it, as `compareRows` weighs them.
  rt.stamper.observe(received.sent);
  const now = rt.deps.clock.now();
  const central = rt.reference.chapterLists;
  const written = await writeRows(rt, async (tx, at) => {
    // What the change writes counts from when it was sent, not from now: an older change applied after it doesn't win over it.
    // Never from after its own stamp: on a clock more than the skew cap behind the server's, the student's next edit is stamped
    // before the change was sent, and must still win.
    const assistant: Written = { origin: "assistant", at: Math.min(received.sent, at.at) };
    const lists = planLists(central, (await loadUserState(tx)).ownLists);
    const outcome = planOutcome(received, lists, await storedState(tx), now);
    // What loses to the row held (on a clock behind the student's other devices) stays as held, here as on every device.
    const ticks: TickWrite[] = [];
    for (const tick of outcome.ticks) if (await putTick(tx, tick, at, weighed(assistant))) ticks.push(tick);
    const settings =
      outcome.settings && (await putUserSetting(tx, "studyPlan", outcome.settings, at, weighed(assistant)))
        ? outcome.settings
        : null;
    const written = asWritten(outcome, new Set(ticks.map((tick) => tick.key)), settings !== null);
    const decks = await deleteNamedDecks(tx, at, received.change?.deleteDecks ?? [], assistant);
    const { cards: change, newDeck, board } = received.change ?? {};
    const { random } = rt.deps;
    const knows = (code: string) => catalogModule(rt.catalog, code) !== undefined;
    const cards = change ? await applyCards(tx, at, change, { assistant, random, knows }) : null;
    const { id, from, sent } = received;
    const page = board ? await applyBoard(tx, at, board, { assistant, from, random, clock: rt.deps.clock }) : null;
    const added = newDeck
      ? await addSentDeck(tx, at, {
          random,
          sent: newDeck,
          moduleCode: deckModule(rt, newDeck),
          arrived: { id, from, sent, arrivedAt: now, title: newDeck.title, cards: deckCards(newDeck) },
          now,
        })
      : null;
    const changed =
      written.changed || decks.deleted.length > 0 || Boolean(cards?.record) || added !== null || Boolean(page?.changed);
    const about = withCards(withDecks(written.record, received, now, decks), received, now, cards);
    const record = withPage(about, received, now, page);
    const kept = await records(tx);
    // Never before the newest kept, on a clock set back since; its 7 days count from `now` all the same.
    const order = kept[0] ? orderOf(kept[0]) : now;
    const placed = record && order > now ? { ...record, order } : record;
    const assistantChanges = placed ? shownChanges([placed, ...kept], now) : kept;
    const connector = mark({ ...NO_CONNECTOR, ...(await loadDeviceValue(tx, "connector", NO_CONNECTOR)) });
    const deckArrivals = added?.deckArrivals;
    await saveDeviceValues(tx, { connector, assistantChanges, ...(deckArrivals ? { deckArrivals } : {}) });
    const learning =
      decks.deleted.length || cards?.record || added
        ? { decks: await storedDecks(tx), notes: await storedNotes(tx) }
        : null;
    const boards = page?.changed ? (await loadUserState(tx)).boards : null;
    return { changed, ticks, settings, assistantChanges, deckArrivals, at, assistant, learning, boards };
  });
  keepTicks(
    rt,
    written.ticks.map((tick) => ({
      ...tick,
      updatedAt: written.at.at,
      origin: written.assistant.origin,
      effectiveAt: written.assistant.at,
    })),
  );
  if (written.settings) rt.user = { ...rt.user, planSettings: written.settings };
  if (written.learning) showLearning(rt, written.learning);
  if (written.boards) rt.user = { ...rt.user, boards: written.boards };
  rt.device = {
    ...rt.device,
    assistantChanges: written.assistantChanges,
    ...(written.deckArrivals ? { deckArrivals: written.deckArrivals } : {}),
  };
  return written.changed;
}

/** The decks and notes as the transaction left them; an open session plans again with them, as after an import. */
function showLearning(rt: Runtime, stored: Pick<Runtime["learning"], "decks" | "notes">): void {
  rt.learning = { ...rt.learning, ...stored };
  for (const session of rt.sync.learningSessions) void session.refresh().catch(() => undefined);
}

/** A record for a change that did nothing in the Lernplan (as a share-only change has no module). */
const emptyRecord = (received: ReceivedChange, now: number): AssistantChange => ({
  id: received.id,
  from: received.from,
  sent: received.sent,
  appliedAt: now,
  module: null,
  rows: [],
  missing: 0,
  kept: 0,
  shareKept: false,
  broken: false,
});

/** The record with what a change did to the cards of a deck, and those it left. */
function withCards(
  record: AssistantChange | null,
  received: ReceivedChange,
  now: number,
  cards: CardsOutcome | null,
): AssistantChange | null {
  if (!cards || (!cards.record && !cards.gone && !cards.kept && !cards.deck)) return record;
  return {
    ...(record ?? emptyRecord(received, now)),
    ...(cards.record ? { cards: cards.record } : {}),
    ...(cards.gone ? { cardsGone: cards.gone } : {}),
    ...(cards.kept ? { cardsKept: cards.kept } : {}),
    ...(cards.deck === "gone" ? { decksGone: 1 } : cards.deck === "kept" ? { decksKept: 1 } : {}),
  };
}

/** The record with what a change did to one of the student's own pages, or that it left it. A proposal has none: the page asks itself. */
function withPage(
  record: AssistantChange | null,
  received: ReceivedChange,
  now: number,
  page: BoardOutcome | null,
): AssistantChange | null {
  if (!page || (!page.record && !page.left && !page.missed)) return record;
  return {
    ...(record ?? emptyRecord(received, now)),
    ...(page.record ? { page: page.record } : {}),
    ...(page.left ? { pageLeft: page.left } : {}),
    ...(page.missed ? { entriesMissed: page.missed } : {}),
  };
}

/**
 * The record with the decks a change deleted and those it found gone; a change that did nothing else gets a record of its own
 * for them.
 */
function withDecks(
  record: AssistantChange | null,
  received: ReceivedChange,
  now: number,
  decks: Awaited<ReturnType<typeof deleteNamedDecks>>,
): AssistantChange | null {
  if (!decks.deleted.length && !decks.gone && !decks.kept) return record;
  return {
    ...(record ?? emptyRecord(received, now)),
    ...(decks.deleted.length ? { decks: decks.deleted } : {}),
    ...(decks.gone ? { decksGone: decks.gone } : {}),
    ...(decks.kept ? { decksKept: decks.kept } : {}),
  };
}

/**
 * Rückgängig: every record shown, newest first, sets back what the line showed where it still holds the change's value. What
 * the student changed since stays and is named; what a newer change wrote stays without a word; a row a change wrote as it was
 * (before = after) keeps its writer and time. A deck a change deleted comes back with its notes, unless it is back already, and
 * changed cards as they were (`undoCards`).
 * What it writes is the student's, counting from now: a change sent before the undo that still waits doesn't overrule it. The
 * records go, as with OK.
 */
export async function undoAssistantChanges(rt: Runtime): Promise<UndoOutcome> {
  const now = rt.deps.clock.now();
  const done = await writeRows(rt, async (tx, at) => {
    const all = await records(tx);
    const shown = shownChanges(all, now);
    const stored = await storedState(tx);
    const current = new Map(stored.ticks.map((t) => [t.key, t.done ? 1 : 0]));
    const byWhom = new Map(stored.ticks.map((t) => [t.key, t.origin]));
    const writes = new Map<string, TickWrite>();
    const kept = new Set<string>();
    let settings: PlanSettings | null = null;
    let shareKept = false;
    for (const record of shown) {
      const moduleCode = record.module;
      for (const [key, before, after] of moduleCode ? [...record.rows].reverse() : []) {
        if (before === after) continue;
        if ((current.get(key) ?? 0) !== after) {
          if (byWhom.get(key) === "student") kept.add(key);
          continue;
        }
        current.set(key, before);
        writes.set(key, { key, moduleCode: moduleCode!, done: before === 1 });
      }
      const held = settings ?? stored.settings;
      if (!record.share || record.share[0] === record.share[1]) continue;
      if (shareOf(held) === record.share[1])
        settings = normalizePlanSettings({ ...held, sharePercent: record.share[0] });
      else if (stored.settingsWritten?.origin === "student") shareKept = true;
    }
    for (const write of writes.values()) await putTick(tx, write, at, byStudent(at));
    if (settings) await putUserSetting(tx, "studyPlan", settings, at, byStudent(at));
    const restored = await restoreDecks(
      tx,
      at,
      shown.flatMap((record) => record.decks ?? []),
    );
    const cards = await undoCards(
      tx,
      at,
      shown.flatMap((record) => record.cards ?? []),
      restored.notes,
    );
    const learning =
      restored.decks || cards.undone ? { decks: await storedDecks(tx), notes: await storedNotes(tx) } : null;
    const pages = await undoBoards(
      tx,
      at,
      shown.flatMap((record) => record.page ?? []),
    );
    const boards = pages.undone ? (await loadUserState(tx)).boards : null;
    const ids = new Set(shown.map((record) => record.id));
    const assistantChanges = all.filter((record) => !ids.has(record.id));
    await saveDeviceValues(tx, { assistantChanges });
    const keptCount = [...kept].filter((key) => !writes.has(key)).length;
    return {
      writes: [...writes.values()],
      settings,
      assistantChanges,
      kept: keptCount,
      shareKept,
      at,
      decks: restored.decks,
      cards,
      learning,
      pages,
      boards,
    };
  });
  keepTicks(
    rt,
    done.writes.map((write) => ({
      ...write,
      updatedAt: done.at.at,
      origin: "student" as const,
      effectiveAt: done.at.at,
    })),
  );
  if (done.settings) rt.user = { ...rt.user, planSettings: done.settings };
  if (done.learning) showLearning(rt, done.learning);
  if (done.boards) rt.user = { ...rt.user, boards: done.boards };
  rt.device = { ...rt.device, assistantChanges: done.assistantChanges };
  return {
    undone: done.writes.length + (done.settings ? 1 : 0) + done.decks + done.cards.undone + done.pages.undone,
    kept: done.kept,
    shareKept: done.shareKept && !done.settings,
    ...(done.cards.kept ? { cardsKept: done.cards.kept } : {}),
    ...(done.cards.decksKept ? { decksKept: done.cards.decksKept } : {}),
    ...(done.pages.kept ? { pagesKept: done.pages.kept } : {}),
  };
}

/** OK: the records shown go; what they changed stays. */
export async function dismissAssistantChanges(rt: Runtime): Promise<void> {
  const now = rt.deps.clock.now();
  const assistantChanges = await rt.db.transaction(async (tx) => {
    const all = await records(tx);
    const ids = new Set(shownChanges(all, now).map((record) => record.id));
    const left = all.filter((record) => !ids.has(record.id));
    await saveDeviceValues(tx, { assistantChanges: left });
    return left;
  });
  rt.device = { ...rt.device, assistantChanges };
}
