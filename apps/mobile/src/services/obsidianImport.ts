/**
 * "Aus Obsidian übernehmen" (moving over from the Obsidian template, without a plugin release): the vault's deck notes and its
 * review logs in one go. Each deck note becomes a deck, or updates the deck with the same title and module, so running the
 * import again changes nothing. Each log line becomes an event on the same card id; then every card is replayed from the whole
 * log, because the imported events sort before anything rated in the app.
 */
import {
  newNoteId,
  parseCardText,
  planImport,
  readDeckFile,
  readPluginLogs,
  type Deck,
  type ExistingNote,
} from "@studium-autopilot/core";
import {
  allEventIds,
  allNoteIds,
  insertEvent,
  loadLearning,
  putDeck,
  putNote,
  storedDecks,
  storedNotes,
  type StoredNote,
} from "../data/learningRepo";
import type { ObsidianFile, ObsidianImportPreview } from "../state/learning";
import { replayAll } from "./learningLog";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

/**
 * The vault's deck notes against the decks and notes `held` (in memory for the preview, as stored for the write) and `taken`,
 * every note id ever used.
 */
function planDecks(
  random: () => number,
  files: readonly ObsidianFile[],
  held: { decks: readonly Deck[]; notes: readonly StoredNote[] },
  taken: ReadonlyMap<string, string>,
) {
  const issued = new Set<string>();
  const newId = () => {
    const id = newNoteId(random, (candidate) => taken.has(candidate) || issued.has(candidate));
    issued.add(id);
    return id;
  };
  const liveOwner = new Map(held.notes.map((n) => [n.id, n.deckId]));
  // Two deck notes of the same title and module (copies in two folders) make one deck, as a second import would.
  const made = new Map<string, string>();
  const planned: StoredNote[] = [];
  let warnings = 0;
  const decks = files
    .filter((file) => /\.md$/i.test(file.name))
    .map((file) => {
      const deck = readDeckFile(file.name, file.text);
      const existing = held.decks.find((d) => d.title === deck.title && d.moduleCode === deck.moduleCode);
      const sameAs = JSON.stringify([deck.title, deck.moduleCode]);
      const deckId = existing?.id ?? made.get(sameAs) ?? `deck-${randomId(random)}`;
      const first = !existing && !made.has(sameAs);
      made.set(sameAs, deckId);
      const parsed = parseCardText(deck.text);
      warnings += parsed.warnings.length;
      const notes: ExistingNote[] = [
        ...held.notes.filter((n) => n.deckId === deckId),
        ...planned.filter((n) => n.deckId === deckId),
      ];
      const plan = planImport(notes, parsed.notes, newId, (id) => liveOwner.has(id) && liveOwner.get(id) !== deckId);
      for (const note of plan.add) liveOwner.set(note.id, deckId);
      planned.push(...plan.add.map((note) => ({ ...note, deckId })));
      return { deck, deckId, existing, new: first, plan };
    });
  return { decks, warnings };
}

export async function previewObsidianImport(
  rt: Runtime,
  files: readonly ObsidianFile[],
): Promise<ObsidianImportPreview> {
  const { random } = rt.deps;
  const { decks, warnings } = planDecks(random, files, rt.learning, await allNoteIds(rt.db));
  const logs = readPluginLogs(files.filter((file) => /\.jsonl$/i.test(file.name)));
  const known = await allEventIds(rt.db);
  const events = logs.events.filter((e) => !known.has(e.id));
  let applied = false;
  return {
    decks: decks.length,
    newDecks: decks.filter((d) => d.new).length,
    added: decks.reduce((n, d) => n + d.plan.add.length, 0),
    updated: decks.reduce((n, d) => n + d.plan.update.length, 0),
    ratings: events.filter((e) => e.kind === "rate").length,
    skipped: { withoutId: logs.withoutId, unreadable: logs.unreadable, textWarnings: warnings },
    async apply() {
      if (applied) return;
      applied = true;
      // Planned again from the decks and notes as stored: what another device changed since the preview isn't written back.
      await writeRows(rt, async (tx, at) => {
        const held = { decks: await storedDecks(tx), notes: await storedNotes(tx) };
        let position = held.decks.length;
        for (const { deck, deckId, plan, ...rest } of planDecks(random, files, held, await allNoteIds(tx)).decks) {
          if (rest.new)
            await putDeck(
              tx,
              { id: deckId, title: deck.title, moduleCode: deck.moduleCode, paused: deck.paused },
              position++,
              at,
            );
          for (const note of [...plan.add, ...plan.update]) await putNote(tx, { ...note, deckId }, at);
        }
        for (const event of events) await insertEvent(tx, event);
        if (events.length) await replayAll(tx);
      }).catch((error: unknown) => {
        // Rolled back: the student may tap again.
        applied = false;
        throw error;
      });
      rt.learning = await loadLearning(rt.db, rt.device.deviceId);
      // An open session plans again from the imported cards and history.
      for (const session of rt.sync.learningSessions) void session.refresh().catch(() => undefined);
      rt.changed();
    },
  };
}
