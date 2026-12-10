import { describe, expect, it } from "vitest";
import { storedNotes } from "./learningRepo";
import { migrate } from "./migrations";
import { moduleStateOf, noteOf, ownEventOf } from "./rowShapes";
import { openNodeDb } from "./testing/nodeDb";
import { loadUserState } from "./userRepo";

describe("synced rows another device wrote", () => {
  it("keeps a module state with code and status, its old `focusArea` as `countsIn`, and drops fields of the wrong type", () => {
    expect(moduleStateOf({ code: "B110", status: "passed", grade: 2.3, focusArea: "vwl", attempt: "zwei" })).toEqual({ code: "B110", status: "passed", grade: 2.3, countsIn: "vwl" });
    expect(moduleStateOf({ code: "B110", status: "bestanden" })).toBeNull();
    expect(moduleStateOf({ status: "passed" })).toBeNull();
    expect(moduleStateOf("B110")).toBeNull();
  });

  it("keeps an own event only with id, title, category and a real date", () => {
    const event = { id: "own:a", title: "Lerngruppe", category: "event", start: "2026-11-10", startMinute: 600, place: 4 };
    expect(ownEventOf(event)).toEqual({
      id: "own:a", source: "own", title: "Lerngruppe", category: "event", start: "2026-11-10", startMinute: 600,
      optional: false, estimated: false, resit: false, interimTest: false, cancelled: false,
    });
    expect(ownEventOf({ ...event, start: "10.11.2026" })).toBeNull();
    expect(ownEventOf({ ...event, category: "party" })).toBeNull();
    expect(ownEventOf({ ...event, category: "toString" })).toBeNull();
    expect(ownEventOf({ ...event, id: undefined })).toBeNull();
  });

  it("keeps a note only with its id, deck, kind and text", () => {
    expect(noteOf({ id: "k1", deckId: "d1", kind: "basic", front: "Frage", back: "Antwort", position: 2 })).toEqual({
      id: "k1", deckId: "d1", kind: "basic", front: "Frage", back: "Antwort", chapter: null, position: 2, sourceKey: null,
    });
    expect(noteOf({ id: "k1", kind: "basic", front: "Frage" })).toBeNull();
    expect(noteOf({ id: "k1", deckId: "d1", kind: "image", front: "Frage" })).toBeNull();
  });

  it("leaves broken rows out of what the app loads instead of failing on them later", async () => {
    const db = openNodeDb();
    await migrate(db);
    const row = (kind: string, key: string, value: unknown) =>
      db.run("INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by, origin) VALUES (?, ?, ?, 0, 1, 'dx', 'student')", [kind, key, JSON.stringify(value)]);
    await row("ownEvent", "own:a", { id: "own:a", title: "Lerngruppe", category: "event", start: "2026-11-10" });
    await row("ownEvent", "own:b", { id: "own:b", title: "Ohne Datum", category: "event" });
    await row("module", "B110", { code: "B110", status: "passed" });
    await row("module", "B111", { code: "B111" });
    await row("note", "k1", { id: "k1", deckId: "d1", kind: "basic", front: "Frage", back: "Antwort", position: 0 });
    await row("note", "k2", { id: "k2", kind: "basic", front: "Ohne Deck" });
    const user = await loadUserState(db);
    expect(user.ownEvents.map((event) => event.id)).toEqual(["own:a"]);
    expect(user.modules.map((state) => state.code)).toEqual(["B110"]);
    expect((await storedNotes(db)).map((note) => note.id)).toEqual(["k1"]);
  });
});
