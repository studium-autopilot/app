import type { Connection } from "@studium-autopilot/connector/client";
import { berlinToUtc, bundledCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { SentDeckContent, SentDeckRow } from "../../state/connector";
import { FAILED_TEXT, keptLine, sampleLabel, sentDeckAdds, sentDeckLine, sentDeckMeta, sentDeckModule, sentDeckTitle, takenText } from "./sentDeckText";

const TODAY = "2026-11-23";
const SENT = berlinToUtc(TODAY, 14 * 60 + 2);
const DAY = 86_400_000;
const catalog = bundledCatalog();

const connection = (patch: Partial<Connection> = {}): Connection => ({ id: "g1", client: "claude.ai", kind: "web", since: 0, refreshed: null, new: false, ended: null, ...patch });
const content = (patch: Partial<SentDeckContent> = {}): SentDeckContent => ({
  title: "Lagrange",
  module: "S100",
  notes: [{ kind: "basic", front: "F", back: "B", chapter: null }],
  cards: 1,
  lines: [],
  ...patch,
});
const row = (patch: Partial<SentDeckRow> = {}): SentDeckRow => ({ id: "d1", connection: connection(), sent: SENT, expires: SENT + 14 * DAY, opened: content(), ...patch });

describe("a sent deck's words", () => {
  it("names the deck, its sender and its cards once it is open, and what it is before", () => {
    expect(sentDeckTitle(row())).toBe("Lagrange");
    expect(sentDeckMeta(row({ opened: content({ cards: 8 }) }))).toBe("von claude.ai · 8 Karten");
    expect(sentDeckMeta(row())).toBe("von claude.ai · 1 Karte");
    expect(sentDeckTitle(row({ opened: null }))).toBe("Kartenstapel");
    expect(sentDeckMeta(row({ opened: "broken" }))).toBe("von claude.ai");
    expect(sentDeckMeta(row({ connection: connection({ kind: "local", client: "example.org" }), opened: null }))).toBe("von Programm auf deinem Rechner");
  });

  it("says when it came and until when it waits", () => {
    expect(sentDeckLine(row(), TODAY)).toBe("von claude.ai · gesendet heute 14:02 · wartet bis Mo 07.12.");
    expect(sentDeckLine(row({ connection: null }), "2026-11-24")).toBe("gesendet gestern, 14:02 · wartet bis Mo 07.12.");
  });

  it("keeps the module only when the student's programme has it", () => {
    expect(sentDeckModule(content(), catalog)).toBe("S100");
    expect(sentDeckModule(content({ module: "ZZ999" }), catalog)).toBeNull();
    expect(sentDeckModule(content({ module: null }), catalog)).toBeNull();
  });

  it("says what Übernehmen adds in cards, as the row and the toast count, and words the lines kept with a remark", () => {
    expect(sentDeckAdds(content({ cards: 8 }))).toBe("Übernehmen legt einen neuen Stapel mit 8 Karten an.");
    expect(sentDeckAdds(content())).toBe("Übernehmen legt einen neuen Stapel mit 1 Karte an.");
    expect(keptLine({ line: 14, code: "mergedLine" })).toBe("Zeile 14: an die Antwort darüber angehängt");
    expect(sampleLabel(7)).toBe("Die ersten 5");
    expect(sampleLabel(5)).toBe("Karten");
    expect(takenText(1)).toBe("Übernommen: 1 Karte.");
    expect(takenText(8)).toBe("Übernommen: 8 Karten.");
    expect(FAILED_TEXT).toEqual({ take: "Übernehmen hat nicht geklappt. Versuch es noch einmal.", discard: "Verwerfen hat nicht geklappt. Versuch es noch einmal." });
  });
});
