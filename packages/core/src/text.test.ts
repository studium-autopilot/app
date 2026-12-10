import { describe, expect, it } from "vitest";
import { cleanLine, cleanText, hasInvisible, nfkc, stripInvisible, titleKey, truncate, utf8Length } from "./text";

describe("stripInvisible", () => {
  it("removes control, zero-width, bidi, BOM and tag characters, and keeps tab and newline", () => {
    const dirty = "a\u0000b​c‮d⁦e﻿f\u{e0041}g\th\ni\u007fj";
    expect(stripInvisible(dirty)).toBe("abcdefg\th\nij");
  });

  it("removes what renders as nothing: variation selectors, the Arabic letter mark, soft hyphen, fillers and format controls", () => {
    const hidden = [0xfe00, 0xfe0f, 0xe0100, 0xe01ef, 0x61c, 0xad, 0x34f, 0x115f, 0x3164, 0xffa0, 0x180b, 0x17b4, 0xfff9, 0x1bca0, 0x1d173, 0x2065];
    const dirty = `Klausur${hidden.map((code) => String.fromCodePoint(code)).join("")} B110`;
    expect(hasInvisible(dirty)).toBe(true);
    expect(stripInvisible(dirty)).toBe("Klausur B110");
    expect(hasInvisible("Klausur B110 äöü 😀 ✓")).toBe(false);
  });
});

describe("cleanLine and cleanText", () => {
  it("cleans a line: NFC, invisible characters out, whitespace collapsed", () => {
    expect(cleanLine("  Prüfung​ \n\t B110  ")).toBe("Prüfung B110");
  });

  it("keeps line breaks in multi-line text, at most one empty line", () => {
    expect(cleanText("Zeile 1  mit   Leerzeichen\r\n\r\n\r\n\r\nZeile 2\rZeile 3 ")).toBe("Zeile 1 mit Leerzeichen\n\nZeile 2\nZeile 3");
  });
});

describe("nfkc", () => {
  it("folds compatibility forms to plain ones, as a URL parser does for a host", () => {
    expect(nfkc("\uff45\uff56\uff49\uff4c\uff0e\uff44\uff45\uff56\uff0f\uff43\uff1f")).toBe("evil.dev/c?");
    expect(nfkc("R\u00b2 \u2024 \ufb01")).toBe("R2 . fi");
  });
});

describe("truncate", () => {
  it("leaves short text alone and cuts long text at a word boundary", () => {
    expect(truncate("Kurz", 10)).toBe("Kurz");
    expect(truncate("Einführung in die Volkswirtschaftslehre", 24)).toBe("Einführung in die…");
  });

  it("cuts inside a long word when there is no space late enough", () => {
    expect(truncate("Wirtschaftswissenschaften", 10)).toBe("Wirtschaf…");
  });

  it("never splits an emoji into half a surrogate pair", () => {
    const cut = truncate("Lernen📚📚📚📚📚📚", 8);
    expect(cut).toBe("Lernen…");
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(cut)).toBe(false);
  });
});

describe("titleKey", () => {
  it("folds case, dashes, ampersands and punctuation, and keeps umlauts", () => {
    expect(titleKey("Gewinn- & Verlust‑Rechnung (GuV)")).toBe("gewinn und verlust rechnung guv");
    expect(titleKey("Übung: Märkte")).toBe(titleKey("übung märkte"));
  });
});

describe("utf8Length", () => {
  // The test runs in Node, which has the encoder; core's own types leave the DOM and Node out.
  const encoded = (text: string) => new (globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder().encode(text).length;

  it("counts as TextEncoder writes: ASCII 1, umlauts 2, the euro sign 3, an emoji 4", () => {
    for (const text of ["", "B110", "Prüfung", "5 €", "Lernen 📚", "Hörsaal – 21 😀"]) expect(utf8Length(text), text).toBe(encoded(text));
    expect(utf8Length("Hörsaal – 21 😀")).toBe(20);
  });

  it("counts a lone surrogate as the three bytes of U+FFFD it is written as, never four", () => {
    // The connector's copy counted a lone high surrogate as 4 and skipped the character after it.
    const lone = ["\uD83D", "a\uD83Db", "\uDE00", "\uD83D😀", "x\uDE00\uD83D"];
    for (const text of lone) expect(utf8Length(text), JSON.stringify(text)).toBe(encoded(text));
    expect(utf8Length("\uD83D")).toBe(3);
    expect(utf8Length("\uD83Da")).toBe(4);
  });
});
