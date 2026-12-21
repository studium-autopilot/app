import { describe, expect, it } from "vitest";
import { isModuleCode, readSentDeck, utf8Length } from "@studium-autopilot/core";
import { sealSnapshot } from "../snapshotBlob";
import { demoSnapshotAt, nodePlatform } from "../testing";
import { MAX_SEALED_DECK_BYTES, openDeck, packDeck, sealDeck } from "./deckBlob";
import { deckNotes, deckPayload, readDeckPayload, type DeckPayload } from "./deckPayload";

const platform = nodePlatform();
const key = new Uint8Array(32).fill(5);
const LINK = "link-aaaaaaaaaaaaaaaaaa";
const DECK = "deck-bbbbbbbbbbbbbbbbbb";

function payloadOf(text: string, title = "Testvokabeln", module: string | null = "B110"): DeckPayload {
  const read = readSentDeck(text);
  if (read.kind !== "deck") throw new Error(read.kind);
  return deckPayload(title, module, read.notes, read.kept);
}

const VOCABULARY = "# Kapitel 1\nHaus :: house\nBaum ::: tree\nein Laubbaum\n\n# Kapitel 2\nDer {{c1::Hund}} bellt.\n";

describe("a sealed deck", () => {
  it("opens with K for its link and id into the same notes, chapters and kept lines", async () => {
    const payload = payloadOf(VOCABULARY);
    const blob = await sealDeck(platform, key, LINK, DECK, payload);
    expect(blob[0]).toBe(1);
    const opened = await openDeck(platform, key, LINK, DECK, blob);
    expect(opened).toEqual({ kind: "ok", deck: payload });
    if (opened.kind !== "ok") return;
    expect(deckNotes(opened.deck)).toEqual([
      { kind: "basic", front: "Haus", back: "house", chapter: "Kapitel 1" },
      { kind: "reversed", front: "Baum", back: "tree\nein Laubbaum", chapter: "Kapitel 1" },
      { kind: "cloze", front: "Der {{c1::Hund}} bellt.", back: "", chapter: "Kapitel 2" },
    ]);
    expect(opened.deck.lines).toEqual([[4, "mergedLine"]]);
  });

  it("doesn't open for another link, another deck id, another key, or with a byte changed", async () => {
    const blob = await sealDeck(platform, key, LINK, DECK, payloadOf(VOCABULARY));
    expect((await openDeck(platform, key, "link-cccccccccccccccccc", DECK, blob)).kind).toBe("undecryptable");
    expect((await openDeck(platform, key, LINK, "deck-dddddddddddddddddd", blob)).kind).toBe("undecryptable");
    expect((await openDeck(platform, new Uint8Array(32).fill(6), LINK, DECK, blob)).kind).toBe("undecryptable");
    for (const at of [0, 5, blob.length - 1]) {
      const changed = blob.slice();
      changed[at] = (changed[at] as number) ^ 1;
      expect((await openDeck(platform, key, LINK, DECK, changed)).kind, `byte ${at}`).toBe("undecryptable");
    }
  });

  it("is never a snapshot sealed with the same K: a snapshot blob doesn't open as a deck, whatever id it is asked as", async () => {
    const snapshot = await sealSnapshot(platform, key, LINK, await demoSnapshotAt());
    for (const id of [DECK, LINK, ""])
      expect((await openDeck(platform, key, LINK, id, snapshot)).kind).toBe("undecryptable");
  });

  it("refuses a payload that isn't one deckPayload makes, though sealed under the right K (a server that isn't the student's)", async () => {
    const good = payloadOf(VOCABULARY);
    const bad: unknown[] = [
      { ...good, v: 2 },
      { ...good, title: "" },
      { ...good, title: "x".repeat(61) },
      // What the server's cleanLine removes: a control character, a right-to-left override, spaces around or in a run.
      { ...good, title: `Voka${String.fromCodePoint(7)}beln` },
      { ...good, title: `Vokabeln ${String.fromCodePoint(0x202e)}nlef` },
      { ...good, title: " Vokabeln  Englisch" },
      // A module the app keeps is any code a newer build may know (`isStoredModuleCode`), never a line break or bidi control.
      { ...good, module: "Statistik\nI" },
      { ...good, module: `B110${String.fromCodePoint(0x202e)}` },
      { ...good, module: "" },
      { ...good, notes: [] },
      { ...good, notes: [["essay", "a", "b", null]] },
      { ...good, notes: [["basic", "", "b", null]] },
      { ...good, notes: [["basic", "a", "b", 7]] },
      { ...good, lines: [[0, "mergedLine"]] },
      { ...good, lines: [[3, "ignoredText"]] },
    ];
    for (const payload of bad) {
      const blob = await sealDeck(platform, key, LINK, DECK, payload as DeckPayload);
      expect((await openDeck(platform, key, LINK, DECK, blob)).kind, JSON.stringify(payload).slice(0, 80)).toBe(
        "invalid",
      );
    }
    expect(readDeckPayload(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });

  it("opens a deck for a module whose code is of a form the app's build doesn't know (a newer server)", async () => {
    const newer = payloadOf(VOCABULARY, "Testvokabeln", "NEU-B 7.IIa");
    expect(isModuleCode("NEU-B 7.IIa")).toBe(false);
    expect(readDeckPayload(JSON.parse(JSON.stringify(newer)))).toEqual(newer);
    const blob = await sealDeck(platform, key, LINK, DECK, newer);
    expect(await openDeck(platform, key, LINK, DECK, blob)).toEqual({ kind: "ok", deck: newer });
  });

  it("seals a vocabulary deck at the byte cap (16,000 bytes of text) under the 8 KiB cap, its JSON as packDeck compares it", async () => {
    const lines: string[] = [];
    for (let i = 0; lines.length < 400; i++) {
      const line = `Wort ${i} mit Umlaut äöü :: word ${i} and ${"x".repeat(i % 7)}`;
      if (utf8Length([...lines, line].join("\n")) > 16_000) break;
      lines.push(line);
    }
    const text = lines.join("\n");
    const payload = payloadOf(text);
    const sealed = await sealDeck(platform, key, LINK, DECK, payload);
    console.log(
      `vocabulary at the caps: ${utf8Length(text)} bytes and ${lines.length} lines of text, ${payload.notes.length} notes, ${sealed.length} bytes sealed`,
    );
    expect(sealed.length).toBeLessThanOrEqual(MAX_SEALED_DECK_BYTES);
    expect((await packDeck(platform, payload)).json).toBe(JSON.stringify(payload));
  });
});
