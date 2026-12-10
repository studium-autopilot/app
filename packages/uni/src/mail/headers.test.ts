import { describe, expect, it } from "vitest";
import { isValidAddress, parseAddressList } from "./addresses";
import { byteStringToBytes, utf8Encode } from "./bytes";
import { decodeHeader, encodeHeaderWords } from "./encodedWords";
import { decodeParams, encodeParam } from "./headerParams";

const raw = (text: string) => byteStringToBytes(text);

describe("encoded words", () => {
  it("decodes B and Q in each charset", () => {
    expect(decodeHeader(raw("=?utf-8?B?w5xidW5nIDM=?="))).toBe("Übung 3");
    expect(decodeHeader(raw("=?UTF-8?Q?Pr=C3=BCfung_am_Montag?="))).toBe("Prüfung am Montag");
    expect(decodeHeader(raw("=?iso-8859-1?q?Gr=FC=DFe?="))).toBe("Grüße");
    expect(decodeHeader(raw("=?ISO-8859-15?Q?=A4_5?="))).toBe("€ 5");
    expect(decodeHeader(raw("=?windows-1252?Q?=84Zitat=93?="))).toBe("„Zitat“");
    expect(decodeHeader(raw("=?us-ascii?Q?plain?="))).toBe("plain");
    expect(decodeHeader(raw("=?utf-8*de?Q?mit_Sprache?="))).toBe("mit Sprache");
  });

  it("joins adjacent words, also a character split between two of them, and keeps text between", () => {
    // "ü" is C3 BC; one sender puts C3 at the end of a word and BC at the start of the next.
    expect(decodeHeader(raw("=?utf-8?Q?Gr=C3?=\r\n =?utf-8?Q?=BC=C3=9Fe?="))).toBe("Grüße");
    expect(decodeHeader(raw("=?utf-8?B?SGFsbG8=?= =?iso-8859-1?Q?_W=FCrde?="))).toBe("Hallo Würde");
    expect(decodeHeader(raw("Re: =?utf-8?Q?=C3=9Cbung?= und mehr"))).toBe("Re: Übung und mehr");
  });

  it("reads raw 8-bit headers as UTF-8 when valid, else Windows-1252, and typed text as it is", () => {
    expect(decodeHeader(utf8Encode("Übung"))).toBe("Übung");
    expect(decodeHeader(Uint8Array.from([0xdc, 0x62]))).toBe("Üb");
    expect(decodeHeader("Łukasz =?utf-8?Q?=C3=9C?=")).toBe("Łukasz Ü");
  });

  it("leaves broken words as text and stays bounded", () => {
    expect(decodeHeader(raw("=?utf-8?X?abc?= =?utf-8?Q?ok"))).toBe("=?utf-8?X?abc?= =?utf-8?Q?ok");
    const hostile = "=?utf-8?Q?a?= ".repeat(20_000);
    expect(decodeHeader(raw(hostile))).toBe("a".repeat(20_000));
  });

  it("encodes non-ASCII text as words of at most 75 characters that decode back", () => {
    const subject = "Rückfrage zur Prüfungsanmeldung – Übungsblatt 3 für Mikroökonomik 🙂";
    const encoded = encodeHeaderWords(subject);
    expect(encoded.split("\r\n ").every((word) => /^=\?utf-8\?B\?[A-Za-z0-9+/=]+\?=$/.test(word) && word.length <= 75)).toBe(true);
    expect(decodeHeader(raw(encoded))).toBe(subject);
    expect(encodeHeaderWords("Plain ASCII")).toBe("Plain ASCII");
    expect(encodeHeaderWords("looks =?like?= a word")).toMatch(/^=\?utf-8\?B\?/);
  });
});

describe("MIME parameters", () => {
  it("joins RFC 2231 sections in their charset and prefers them over the plain value", () => {
    const params = decodeParams([
      ["NAME", "fallback.pdf"],
      ["name*0*", "utf-8''%C3%9Cbungs"],
      ["name*1*", "blatt%20"],
      ["name*2", "3.pdf"],
      ["charset", "utf-8"],
    ]);
    expect(Object.fromEntries(params)).toEqual({ name: "Übungsblatt 3.pdf", charset: "utf-8" });
    expect(decodeParams([["filename*", "iso-8859-1'de'Gr%FC%DFe.txt"]]).get("filename")).toBe("Grüße.txt");
    // Sections without the first are no value: the plain one stays.
    expect(decodeParams([["filename", "blatt.pdf"], ["filename*1", "rest"]]).get("filename")).toBe("blatt.pdf");
  });

  it("reads RFC 2047 words and raw UTF-8 in plain values", () => {
    expect(decodeParams([["filename", "=?utf-8?B?w5xidW5nLnBkZg==?="]]).get("filename")).toBe("Übung.pdf");
    expect(decodeParams([["filename", utf8Encode("Lösung.pdf")]]).get("filename")).toBe("Lösung.pdf");
  });

  it("stops at a gap in the sections", () => {
    expect(decodeParams([["name*0", "a"], ["name*2", "c"]]).get("name")).toBe("a");
  });

  it("writes ASCII quoted and the rest as RFC 2231 sections that read back", () => {
    expect(encodeParam("filename", 'Blatt "3".pdf')).toEqual(['filename="Blatt \\"3\\".pdf"']);
    expect(encodeParam("filename", "Übung.pdf")).toEqual(["filename*=utf-8''%C3%9Cbung.pdf"]);
    const long = `${"Präsentation ".repeat(6)}.pptx`;
    const pieces = encodeParam("filename", long);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((piece) => piece.length <= 75)).toBe(true);
    const pairs = pieces.map((piece) => piece.split("=") as [string, string]).map(([name, ...value]) => [name, value.join("=")] as const);
    expect(decodeParams(pairs).get("filename")).toBe(long.replace(/\s+/g, " "));
  });
});

describe("address lists", () => {
  it("reads names, quotes, comments, groups and both separators", () => {
    const list = parseAddressList(
      'Erika Musterfrau <erika@example.org>, "Muster, Max" <max.muster@example.com>; plain@example.net, ' +
        "old@example.org (Old Style), Team: a@example.org, b@example.org;, =?utf-8?Q?J=C3=BCrgen?= <j@example.org>",
    );
    expect(list).toEqual({
      addresses: [
        { name: "Erika Musterfrau", address: "erika@example.org" },
        { name: "Muster, Max", address: "max.muster@example.com" },
        { name: null, address: "plain@example.net" },
        { name: "Old Style", address: "old@example.org" },
        { name: null, address: "a@example.org" },
        { name: null, address: "b@example.org" },
        { name: "Jürgen", address: "j@example.org" },
      ],
      invalid: [],
    });
  });

  it("returns entries without a usable address as invalid", () => {
    expect(parseAddressList("Erika, erika@, <a b@example.org>, ok@example.org")).toEqual({
      addresses: [{ name: null, address: "ok@example.org" }],
      invalid: ["Erika", "erika@", "<a b@example.org>"],
    });
  });

  it("accepts only plain ASCII addresses SMTP can carry", () => {
    expect(["a@example.org", "a.b+c@sub.example.org"].map(isValidAddress)).toEqual([true, true]);
    expect(["a@b", "a b@example.org", "a@example.org\r\nRCPT", "ü@example.org", "a..b@example.org", "<a@example.org>"].map(isValidAddress))
      .toEqual([false, false, false, false, false, false]);
  });
});
