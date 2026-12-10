/**
 * Test support, imported only by tests: what the matrix's devices do and what they end with. The student's data a device holds
 * (`held`), syncs in rounds until nothing changes (`converge`) and day after day (`days`), and the edits each case makes: a
 * to-do, a profile field, a module's grade, an acknowledgment, ratings and an undo, each through the app's own actions.
 */
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import { addDeck, addNote } from "../../../cardActions";
import { rateCard, undoRating } from "../../../learningLog";
import * as study from "../../../studyActions";
import type { SyncOutcome } from "../../runSync";
import type { Device, Fleet } from "./fleet";

const SECOND = 1000;
const DAY = 86_400_000;

/** What a device holds of the student's data: equal on devices that converged. */
export interface Held {
  rows: unknown[];
  /** Learning event ids, each once. */
  events: string[];
  cards: unknown[];
  /** Acknowledgments by document: `[id, seenSha, seenAt]`. */
  seen: unknown[];
}

export async function held(device: Device): Promise<Held> {
  const db = device.rt.db;
  return {
    rows: await db.all("SELECT kind, key, value, deleted, updated_at, updated_by FROM user_row ORDER BY kind, key"),
    events: (await db.all<{ id: string }>("SELECT id FROM learning_event ORDER BY id")).map((event) => event.id),
    cards: await db.all("SELECT * FROM card_state ORDER BY card_id"),
    seen: (await db.all<{ id: string; seen_sha: string | null; seen_at: number | null }>("SELECT id, seen_sha, seen_at FROM document_state WHERE seen_at IS NOT NULL ORDER BY id"))
      .map((row) => [row.id, row.seen_sha, row.seen_at]),
  };
}

export interface Converged {
  /** Rounds until a round changed nothing on any device (at most `max`). */
  rounds: number;
  /** What each device held after the last round, by name. */
  held: Map<string, Held>;
  /** Every outcome of the last round, by device name. */
  outcomes: Map<string, Partial<Record<string, SyncOutcome>>>;
}

/** What changes when a sync brings anything: rows and acknowledgments, and how many events (they only grow; cards follow them). */
async function fingerprint(device: Device): Promise<unknown> {
  const db = device.rt.db;
  return [
    await db.all("SELECT kind, key, updated_at, updated_by, deleted FROM user_row ORDER BY kind, key"),
    await db.get("SELECT COUNT(*) AS n FROM learning_event"),
    await db.all("SELECT id, seen_at, seen_t, seen_by FROM document_state WHERE seen_at IS NOT NULL ORDER BY id"),
    device.rt.device.deviceId,
  ];
}

/**
 * Every device syncs each of its backends, round after round (the clock a second on after each), until a round changes nothing:
 * no device's data and no file on either backend. Throws when round `max` still changed something: a fleet that never settles
 * (a device rewriting a file every round while the rows stay equal) must not pass as converged.
 */
export async function converge(fleet: Fleet, max = 6): Promise<Converged> {
  let before: string[] = [];
  const outcomes = new Map<string, Partial<Record<string, SyncOutcome>>>();
  for (let round = 1; ; round++) {
    for (const device of fleet.devices) outcomes.set(device.name, await device.sync());
    fleet.world.clock.advance(SECOND);
    const print = [...(await Promise.all(fleet.devices.map(async (device) => JSON.stringify(await fingerprint(device))))), await fleet.files()];
    if (print.join("\n") === before.join("\n")) {
      const now = new Map(await Promise.all(fleet.devices.map(async (device) => [device.name, await held(device)] as const)));
      return { rounds: round, held: now, outcomes };
    }
    if (round === max) {
      const changed = [...fleet.devices.map((device) => device.name), "the files on the backends"].filter((_, at) => print[at] !== before[at]);
      throw new Error(`the fleet didn't settle in ${max} rounds: round ${max} still changed ${changed.join(", ")}`);
    }
    before = print;
  }
}

/**
 * Every device syncs day after day (a day's rounds until nothing changes, then the next day) until a day changes no file. Throws
 * when day `most` still changed one.
 */
export async function days(f: Fleet, most: number): Promise<{ days: number; devicePuts: number; spacePuts: number }> {
  let devicePuts = 0;
  let spacePuts = 0;
  let before = "";
  for (let day = 1; ; day++) {
    await converge(f, 4);
    const [device] = await f.world.fake.rows<{ puts: number }>("SELECT MAX(puts) AS puts FROM relay_device");
    const [space] = await f.world.fake.rows<{ puts: number }>("SELECT MAX(puts) AS puts FROM relay_space");
    devicePuts = Math.max(devicePuts, device?.puts ?? 0);
    spacePuts = Math.max(spacePuts, space?.puts ?? 0);
    const now = await f.files();
    if (now === before) return { days: day, devicePuts, spacePuts };
    if (day === most) throw new Error(`the fleet didn't settle in ${most} days: day ${most} still changed the files on the backends`);
    before = now;
    f.world.clock.advance(DAY);
  }
}

/** A document every device lists (as each finds it in ILIAS itself): acknowledgments travel only for listed ones. */
export const DOCUMENT = (id: string, sha: string): DocumentRow => ({
  id, courseId: "1000", parentId: "1000", type: "file", title: id, url: "https://x", description: "", properties: ["pdf"], extension: "pdf",
  size: 1, modifiedDate: null, listing: "", position: 0, blockTitle: "", name: `${id}.pdf`, firstSeenAt: 0, removedAt: null, file: "local",
  downloadStartedAt: null, sha256: sha, bytes: 1, fileModifiedAt: 1, fileListing: "", downloadedAt: 0, oversize: false, failures: 0,
  retryAt: 0, deletedAt: null,
});

/** The documents of the matrix: every device lists them. */
export const DOCUMENTS = ["1001", "1002", "1003", "1004"];

export async function listDocuments(device: Device): Promise<void> {
  for (const id of DOCUMENTS) await device.rt.documentStore.putDocument(DOCUMENT(id, `sha-${id}`));
}

/** The to-do of the first start, which a later device deletes. */
export const FIRST_TODO = "Klausur anmelden";

/**
 * The first device's start: the profile of a first start, a to-do and a deck of four cards, which the others rate once they hold
 * it.
 */
export async function firstStart(device: Device): Promise<void> {
  await study.writeProfile(device.rt, { studyStart: "WS 2025/26", track: "open", leaveSemesters: [], onboarded: true }, "firstStart");
  await study.addTodo(device.rt, { text: FIRST_TODO });
  const deck = await addDeck(device.rt, { title: "Makro", moduleCode: null });
  for (const front of ["BIP", "Inflation", "Zins", "Geldmenge"]) await addNote(device.rt, deck, { kind: "basic", front, back: `${front}?` });
}

/** The profile field each device edits, by its place in the fleet: fields of one row, which merge field by field. */
const PROFILE_EDITS = [{ firstName: "Alex" }, { targetGrade: 1.7 }, { studyStart: "WS 2024/25" }, { firstName: "Alexandra" }] as const;
const MODULES = ["B110", "B120", "B130", "B140", "B150", "B160"];

export interface Edited {
  todo: string;
  /** The ratings it made that stand, and the one it took back. */
  rated: string[];
  undone: string | null;
}

/**
 * Device `index`'s edits: a to-do of its own, a profile field, a module's grade, an acknowledgment of one document, two ratings
 * and (`undo`) one taken back. The device must hold the deck (`firstStart` here or synced).
 */
export async function edit(device: Device, index: number, undo = true): Promise<Edited> {
  const rt = device.rt;
  // The devices edit one after another, a second apart: of two edits of one field the later one wins.
  (rt.deps.clock as { advance?: (ms: number) => void }).advance?.(SECOND);
  const todo = `${device.name}: Übungsblatt ${index + 1}`;
  await study.addTodo(rt, { text: todo });
  await study.writeProfile(rt, PROFILE_EDITS[index % PROFILE_EDITS.length]!, "edit");
  await study.setModuleState(rt, MODULES[index % MODULES.length]!, { status: "passed", grade: 1 + (index % 4) * 0.3 });
  await listDocuments(device);
  await markSeen(rt.documentStore, [DOCUMENTS[index % DOCUMENTS.length]!], rt.deps.clock);
  const cards = rt.learning.notes.map((note) => note.id);
  if (cards.length === 0) throw new Error(`${device.name} holds no cards to rate`);
  const card = cards[index % cards.length]!;
  const first = await rateCard(rt, card, 3, 4000);
  const second = await rateCard(rt, cards[(index + 1) % cards.length]!, 4, 2000);
  if (!undo) return { todo, rated: [first.eventId, second.eventId], undone: null };
  await undoRating(rt, second.eventId, cards[(index + 1) % cards.length]!);
  return { todo, rated: [first.eventId], undone: second.eventId };
}

/** Deletes another device's to-do, which this device holds. */
export async function deleteTodo(device: Device, text: string): Promise<void> {
  const todo = device.rt.user.todos.find((one) => one.text === text);
  if (!todo) throw new Error(`${device.name} doesn't hold "${text}"`);
  await study.deleteTodo(device.rt, todo.id);
}

export const todos = (device: Device): string[] => device.rt.user.todos.map((todo) => todo.text).sort();
