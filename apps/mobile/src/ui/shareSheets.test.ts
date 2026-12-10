import { describe, expect, it } from "vitest";
import { sharesGroup, shareSheets } from "./shareSheets";

const a = "file:///Documents/B110/B110%20Folien%2001.pdf";
const b = "file:///Documents/B110/B110%20Folien%2002.pdf";
const c = "file:///Documents/B110/B110%20Blatt%201.pdf";

describe("shareSheets", () => {
  it("puts several documents in one sheet where the binary can", () => {
    expect(shareSheets([a, b, c], true)).toEqual([[a, b, c]]);
  });

  it("falls back to one sheet per document, in the order chosen", () => {
    expect(shareSheets([b, a], false)).toEqual([[b], [a]]);
  });

  it("shares a single document alone either way", () => {
    expect(shareSheets([a], true)).toEqual([[a]]);
    expect(shareSheets([], true)).toEqual([]);
  });
});

describe("sharesGroup", () => {
  it("offers 'Alle teilen' for two or more documents on the device, only where they go in one sheet", () => {
    expect(sharesGroup([{ uri: a }, { uri: b }], true)).toBe(true);
    expect(sharesGroup([{ uri: a }, { uri: b }], false)).toBe(false);
  });

  it("doesn't count documents that aren't on the device yet", () => {
    expect(sharesGroup([{ uri: a }, { uri: null }, { uri: null }], true)).toBe(false);
  });
});
