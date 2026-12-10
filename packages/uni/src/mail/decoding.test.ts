import { describe, expect, it } from "vitest";
import { base64Decode, base64Encode, base64EncodeBytes, byteStringToBytes, bytesToByteString, isUtf8, utf8Decode, utf8Encode } from "./bytes";
import { decodeCharset } from "./charsets";
import { decodeQuotedPrintable, decodeTransfer, encodeQuotedPrintable } from "./transferEncoding";

const ascii = (text: string) => byteStringToBytes(text);
// Node's own encoders as the reference; the package's tsconfig knows neither.
const node = globalThis as unknown as {
  Buffer: { from(data: Uint8Array): { toString(encoding: "base64"): string } };
  TextEncoder: new () => { encode(text: string): Uint8Array };
};
const bytes = (...values: number[]) => Uint8Array.from(values);

describe("UTF-8", () => {
  it("round-trips every plane and matches the platform encoder", () => {
    const text = "Grüße € 𝄞 日本 \u0000 end";
    expect(utf8Encode(text)).toEqual(new node.TextEncoder().encode(text));
    expect(utf8Decode(utf8Encode(text))).toBe(text);
  });

  it("replaces broken, overlong and surrogate sequences byte by byte", () => {
    expect(utf8Decode(bytes(0x61, 0xc3))).toBe("a�");
    expect(utf8Decode(bytes(0xc0, 0xaf))).toBe("��");
    expect(utf8Decode(bytes(0xed, 0xa0, 0x80))).toBe("���");
    expect(utf8Decode(bytes(0xff, 0x41))).toBe("�A");
    expect([isUtf8(ascii("plain")), isUtf8(bytes(0xfc)), isUtf8(utf8Encode("�"))]).toEqual([true, false, true]);
  });

  it("stays linear on a large broken input", () => {
    const large = new Uint8Array(2_000_000).fill(0xff);
    expect(utf8Decode(large).length).toBe(2_000_000);
  });
});

describe("base64", () => {
  it("matches Node's encoder, with and without 76-character lines", () => {
    for (const length of [0, 1, 2, 3, 57, 58, 1000]) {
      const data = Uint8Array.from({ length }, (_, i) => (i * 37) & 0xff);
      const reference = node.Buffer.from(data).toString("base64");
      expect(base64Encode(data)).toBe(reference);
      const lines = bytesToByteString(base64EncodeBytes(data, 76));
      expect(lines).toBe(reference ? `${reference.match(/.{1,76}/g)?.join("\r\n")}\r\n` : "");
      expect(lines.split("\r\n").every((line) => line.length <= 76)).toBe(true);
      expect(base64Decode(lines)).toEqual(data);
    }
  });

  it("decodes leniently: line breaks, spaces and junk skipped, glued encodings kept", () => {
    expect(utf8Decode(base64Decode("SGFs\r\nbG8 g\td2Vs*dA=="))).toBe("Hallo welt");
    expect(utf8Decode(base64Decode("SGk=SGk="))).toBe("HiHi");
    expect(base64Decode(ascii("SGFsbG8"))).toEqual(ascii("Hallo"));
  });
});

describe("charsets", () => {
  it("reads the five charsets mail students get", () => {
    expect(decodeCharset(utf8Encode("Übung"), "UTF-8")).toBe("Übung");
    expect(decodeCharset(bytes(0xdc, 0x62, 0x75, 0x6e, 0x67), "iso-8859-1")).toBe("Übung");
    expect(decodeCharset(bytes(0x80, 0x93, 0x96), "ISO-8859-1")).toBe("€“–"); // Windows text labelled Latin-1
    expect(decodeCharset(bytes(0xa4, 0xbd), "iso-8859-15")).toBe("€œ");
    expect(decodeCharset(bytes(0x84, 0x93), "windows-1252")).toBe("„“");
    expect(decodeCharset(ascii("plain"), '"us-ascii"')).toBe("plain");
    expect(decodeCharset(utf8Encode("Grüße"), "us-ascii")).toBe("Grüße");
  });

  it("reads an unknown charset as UTF-8 with replacement characters", () => {
    expect(decodeCharset(bytes(0x48, 0x69, 0xa4), "koi8-r")).toBe("Hi�");
    expect(decodeCharset(utf8Encode("ok"), null)).toBe("ok");
  });
});

describe("transfer encodings", () => {
  it("decodes quoted-printable with soft breaks, also with spaces before the break and lone LF", () => {
    const encoded = "Gr=C3=BC=C3=9Fe aus T=C3=BCbingen, das ist eine sehr lange Zeile, die umgebr=\r\nochen wurde =  \r\nund =\nweiter";
    expect(utf8Decode(decodeQuotedPrintable(ascii(encoded)))).toBe(
      "Grüße aus Tübingen, das ist eine sehr lange Zeile, die umgebrochen wurde und weiter");
  });

  it("keeps a stray '=' and lowercase hex", () => {
    expect(bytesToByteString(decodeQuotedPrintable(ascii("a=zz b=3d c=")))).toBe("a=zz b= c");
  });

  it("passes 7bit, 8bit, binary and unknown encodings through", () => {
    const raw = utf8Encode("Ä");
    for (const encoding of ["7bit", "8BIT", "binary", "x-uuencode", null]) expect(decodeTransfer(raw, encoding)).toEqual(raw);
    expect(decodeTransfer(ascii("w4Q="), "BASE64")).toEqual(raw);
  });

  it("writes quoted-printable lines of at most 76 characters that decode back", () => {
    const text = `${"Prüfungsanmeldung ".repeat(12)}\nZeile mit Leerzeichen am Ende \nä=b\t\n.\n`;
    const encoded = encodeQuotedPrintable(text);
    expect(encoded.split("\r\n").every((line) => line.length <= 76)).toBe(true);
    expect(encoded).toContain("Ende=20\r\n");
    expect(encoded).toContain("=C3=A4=3Db=09\r\n");
    expect(utf8Decode(decodeQuotedPrintable(ascii(encoded))).replace(/\r\n/g, "\n")).toBe(text);
  });

  it("never splits an escape across a soft break", () => {
    const encoded = encodeQuotedPrintable("ü".repeat(60));
    for (const line of encoded.split("\r\n")) expect(line).toMatch(/^(?:=[0-9A-F]{2})*=?$/);
  });
});
