import { describe, expect, it } from "vitest";
import { cleanLine, cleanText, hasInvisible, nfkc, stripInvisible, titleKey, truncate, utf8Length } from "./text";

describe("text helpers", () => {
  it("strips control, bidi, zero-width and format-invisible characters while keeping tab and newline", () => {
    expect(stripInvisible("a\u0000b\u200bc\u202ed\u2066e\ufeff\u{e0041}f\tg\nh")).toBe("abcdef\tg\nh");
    expect(hasInvisible("Klausur\u00ad B110")).toBe(true);
    expect(hasInvisible("Klausur B110 äöü 😀 ✓")).toBe(false);
  });

  it("cleans lines, folds NFKC compatibility forms, truncates without splitting surrogates, and normalises titles", () => {
    expect(cleanLine("  Pru\u0308fung\u200b \n\t B110  ")).toBe("Prüfung B110");
    expect(cleanText("Zeile 1  mit   Leerzeichen\r\n\r\n\r\nZeile 2 ")).toBe("Zeile 1 mit Leerzeichen\n\nZeile 2");
    expect(nfkc("\uff45\uff56\uff49\uff4c\uff0e\uff44\uff45\uff56")).toBe("evil.dev");
    expect(truncate("Lernen📚📚📚📚📚📚", 8)).toBe("Lernen…");
    expect(titleKey("Gewinn- & Verlust‑Rechnung (GuV)")).toBe("gewinn und verlust rechnung guv");
  });

  it("matches TextEncoder UTF-8 byte length including lone surrogates as U+FFFD (3 bytes)", () => {
    const encoded = (text: string) =>
      new (
        globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } }
      ).TextEncoder().encode(text).length;
    for (const text of ["", "Prüfung", "5 €", "Hörsaal – 21 😀", "\uD83D", "a\uD83Db", "\uDE00", "\uD83D😀"]) {
      expect(utf8Length(text), JSON.stringify(text)).toBe(encoded(text));
    }
    expect(utf8Length("\uD83D")).toBe(3);
  });
});
