import { describe, expect, it } from "vitest";
import { tileColumns, tilesPerRow, wordWidth } from "./tileColumns";

describe("tileColumns", () => {
  it("fills every row where a number of columns allows it", () => {
    expect(tileColumns(12, 7)).toBe(6);
    expect(tileColumns(7, 7)).toBe(7);
    expect(tileColumns(12, 5)).toBe(4);
    expect(tileColumns(12, 2)).toBe(2);
  });

  it("else leaves the fewest cells empty, and never squeezes below half the row", () => {
    expect(tileColumns(9, 7)).toBe(5);
    expect(tileColumns(7, 5)).toBe(4);
    expect(tileColumns(7, 2)).toBe(2);
  });

  it("measures a word near SF Pro's width, never far under it", () => {
    // SF Pro 15 pt semibold, measured: 173 and 158 pt.
    expect(wordWidth("Fremdsprachenzentrum", 15)).toBeGreaterThanOrEqual(173);
    expect(wordWidth("Fremdsprachenzentrum", 15)).toBeLessThan(173 * 1.08);
    expect(wordWidth("Universitätsbibliothek", 15)).toBeGreaterThanOrEqual(158);
  });

  it("puts only as many tiles in a row as leave every word whole (review o2: 'Universitätsbiblio-/thek' six to a row)", () => {
    const portals = [
      { name: "Universitätsbibliothek", about: "Katalog, E-Books, Datenbanken" },
      { name: "Fremdsprachenzentrum", about: "Sprachkurse" },
      { name: "Alma", about: "Prüfungsanmeldung, Noten, Bescheinigungen" },
    ];
    // iPad Pro 13" landscape (1336 pt between the margins, 12 pt gaps): five fit, six cut the words.
    expect(tilesPerRow(portals, 1336, 12, 1, 6)).toBe(5);
    expect(tileColumns(12, tilesPerRow(portals, 1336, 12, 1, 6))).toBe(4);
    // Upright and on a smaller iPad fewer; larger text fewer still.
    expect(tilesPerRow(portals, 992, 12, 1, 5)).toBe(4);
    expect(tilesPerRow(portals, 1336, 12, 1.35, 6)).toBe(4);
    // Short names keep the most the row allows.
    expect(tilesPerRow([{ name: "Alma", about: "Noten" }], 1336, 12, 1, 6)).toBe(6);
    for (const n of [2, 3, 4, 5, 6]) {
      const per = tilesPerRow(portals, 1336, 12, 1, n);
      expect((1336 - (per - 1) * 12) / per - 58).toBeGreaterThanOrEqual(wordWidth("Fremdsprachenzentrum", 15));
    }
  });

  it("gives several groups one number, the one that leaves the fewest cells empty in all (their grids line up)", () => {
    // Portale and Studium & Beratung: a third iPad's three a row gave the pages two a row (review of O3).
    expect(tileColumns([12, 8], 3)).toBe(2);
    expect(tileColumns([12, 8], 5)).toBe(4);
    expect(tileColumns([12, 8], 6)).toBe(4);
    expect(tileColumns([12], 6)).toBe(tileColumns(12, 6));
  });

  it("puts a few tiles in one row", () => {
    expect(tileColumns(3, 7)).toBe(3);
    expect(tileColumns(0, 7)).toBe(1);
  });
});
