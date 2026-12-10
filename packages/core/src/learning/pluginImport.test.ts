import { describe, expect, it } from "vitest";
import { cardsOfNote } from "./cards";
import { parseCardText } from "./parseText";
import { readDeckFile, readPluginLogs } from "./pluginImport";
import { replay } from "./replay";

const T = Date.UTC(2026, 9, 20, 8, 0);
const line = (value: object) => JSON.stringify(value);

describe("moving over from Obsidian", () => {
  it("reads a deck note: module from the front matter or the name, paused, the cards with their ids", () => {
    const text = ["---", "typ: karteikarten", 'code: "E101"', "pausiert: true", "---", "", "Opportunitätskosten :: entgangener Nutzen ^k0e1001"].join("\n");
    const deck = readDeckFile("Karteikarten/E101 Karteikarten.md", text);
    expect(deck).toMatchObject({ title: "E101 Karteikarten", moduleCode: "E101", paused: true });
    expect(parseCardText(deck.text).notes.map((n) => n.id)).toEqual(["k0e1001"]);
    expect(readDeckFile("S100 Kapitel 2.md", "Q :: A")).toMatchObject({ title: "S100 Kapitel 2", moduleCode: "S100", paused: false });
    expect(readDeckFile("Vokabeln.md", "---\ncode: kein Code\n---\nQ :: A").moduleCode).toBeNull();
  });

  it("turns the device logs into events on the same card ids, once each, and replays them", () => {
    const phone = [
      line({ v: 1, geraet: "g-1a2b3c", inhalt: "Lernstand der Karteikarten (Studium Autopilot)" }),
      line({ k: "k0e1001", t: T, b: 3, d: 4200 }),
      line({ k: "k0e1001-r", t: T + 60_000, b: 1, d: 999_999 }),
      line({ k: "k0e1002", t: T + 120_000, a: "aus" }),
      line({ k: "?3f2a", t: T + 130_000, b: 3 }),
      "{kaputt",
      line({ k: "k0e1003", t: T + 140_000, a: "unbekannt" }),
    ].join("\n");
    // A synced copy of the same file under another name repeats its lines.
    const copy = [line({ v: 1, geraet: "g-1a2b3c" }), line({ k: "k0e1001", t: T, b: 3, d: 4200 }), line({ k: "k0e1002", t: T + 200_000, a: "an" })].join("\n");
    const logs = readPluginLogs([{ name: "g-1a2b3c.jsonl", text: phone }, { name: "g-1a2b3c (1).jsonl", text: copy }]);
    expect(logs).toMatchObject({ withoutId: 1, unreadable: 2 });
    expect(logs.events.map((e) => [e.id, e.kind, e.cardId])).toEqual([
      [`obs-g-1a2b3c:${T * 1000}`, "rate", "k0e1001"],
      [`obs-g-1a2b3c:${(T + 60_000) * 1000}`, "rate", "k0e1001-r"],
      [`obs-g-1a2b3c:${(T + 120_000) * 1000}`, "suspend", "k0e1002"],
      [`obs-g-1a2b3c:${(T + 200_000) * 1000}`, "unsuspend", "k0e1002"],
    ]);
    expect(logs.events[1]).toMatchObject({ durationMs: 60_000 });
    // The ids match the app's cards of the same note, so the history lands on them.
    const [note] = parseCardText("Opportunitätskosten ::: entgangener Nutzen ^k0e1001").notes;
    const ids = cardsOfNote({ id: note!.id!, kind: note!.kind, front: note!.front }).map((c) => c.id);
    expect(ids).toEqual(["k0e1001", "k0e1001-r"]);
    const states = replay(logs.events).states;
    expect([states.get("k0e1001")?.phase, states.get("k0e1001-r")?.lapses, states.get("k0e1002")?.suspended]).toEqual(["learning", 0, false]);
    // Reading the same logs again gives the same ids, so a second import adds nothing.
    expect(readPluginLogs([{ name: "g-1a2b3c.jsonl", text: phone }]).events.map((e) => e.id)).toEqual(logs.events.slice(0, 3).map((e) => e.id));
  });

  it("keeps two actions of one instant apart", () => {
    const text = [line({ k: "k0a0001", t: T, a: "aus" }), line({ k: "k0a0002", t: T, a: "aus" })].join("\n");
    expect(readPluginLogs([{ name: "ipad.jsonl", text }]).events.map((e) => e.seq)).toEqual([T * 1000, T * 1000 + 1]);
  });
});
