import { describe, expect, it } from "vitest";
import { UniError } from "../errors";
import { attachmentsOf, chooseBody, findPart, hasAttachments } from "./bodyParts";
import { byteStringToBytes, bytesToByteString, utf8Encode } from "./bytes";
import { MailProtocolError } from "./failure";
import { bodyStructureOf, fetchedMail, parseInternalDate, referencesOf } from "./imapFetch";
import { parseResponse, parseValues, stringOf, type ImapValue } from "./imapParse";
import { createByteReader, readResponse, type RawResponse } from "./imapReader";
import { uidSet } from "./imapOps";
import type { MailSocket } from "./types";

/** A socket that hands out `chunks` one per read. */
function chunkSocket(chunks: string[]): MailSocket {
  const queue = chunks.map((chunk) => byteStringToBytes(chunk));
  return {
    write: async () => undefined,
    read: async () => queue.shift() ?? null,
    startTls: async () => undefined,
    close: async () => undefined,
  };
}

const raw = (...lines: string[]): RawResponse => ({ lines, literals: [] });
/** Values with strings as text, for readable expectations. */
const plain = (value: ImapValue): unknown => (Array.isArray(value) ? value.map(plain) : value instanceof Uint8Array ? `"${stringOf(value)}"` : value);
const values = (line: string) => parseValues(raw(line), 0).map(plain);
const structure = (text: string) => bodyStructureOf(parseValues(raw(text), 0)[0]);

describe("response framing", () => {
  it("reads lines and literals across chunk borders, CRLF or LF", async () => {
    const reader = createByteReader(chunkSocket(["* 1 FETCH (BODY[1] {1", "1}\r\nhello", " world)\r\n* OK", " done\na1 OK fine\r\n"]), 1000);
    const first = await readResponse(reader, 1000, 1000);
    expect(first?.lines).toEqual(["* 1 FETCH (BODY[1] {11}", ")"]);
    expect(first?.literals.map((bytes) => bytesToByteString(bytes))).toEqual(["hello world"]);
    expect((await readResponse(reader, 1000, 1000))?.lines).toEqual(["* OK done"]);
    expect((await readResponse(reader, 1000, 1000))?.lines).toEqual(["a1 OK fine"]);
    expect(await readResponse(reader, 1000, 1000)).toBeNull();
  });

  it("refuses a literal or a line over the limit instead of buffering it", async () => {
    await expect(readResponse(createByteReader(chunkSocket(["* 1 FETCH (BODY[1] {5000}\r\n"]), 1000), 1000, 1000)).rejects.toThrow(MailProtocolError);
    await expect(readResponse(createByteReader(chunkSocket(["x".repeat(600), "y".repeat(600)]), 1000), 1000, 1000)).rejects.toThrow(MailProtocolError);
  });

  it("reads a literal only on a data line: a status or continuation ending in {n} ends its response", async () => {
    const reader = createByteReader(chunkSocket(["+ send {5}\r\n* OK [ALERT] hi {3}\r\na1 NO try {2}\r\n* BYE {9}\r\n* 2 FETCH (BODY[1] {2}\r\nok)\r\n"]), 1000);
    const lines = [];
    for (let i = 0; i < 5; i++) lines.push((await readResponse(reader, 1000, 1000))?.lines);
    expect(lines).toEqual([["+ send {5}"], ["* OK [ALERT] hi {3}"], ["a1 NO try {2}"], ["* BYE {9}"], ["* 2 FETCH (BODY[1] {2}", ")"]]);
  });

  it("bounds a response of endless empty literals by its lines and its bytes", async () => {
    const endless = Array.from({ length: 5000 }, () => "* 1 FETCH (X {0}\r\n");
    await expect(readResponse(createByteReader(chunkSocket(endless), 1_000_000), 1000, 1_000_000)).rejects.toThrow(MailProtocolError);
    await expect(readResponse(createByteReader(chunkSocket(endless), 1000), 1000, 1000)).rejects.toThrow(MailProtocolError);
  });

  it("passes the socket's timeout on", async () => {
    const socket: MailSocket = { ...chunkSocket([]), read: async () => Promise.reject(new UniError("timeout")) };
    await expect(readResponse(createByteReader(socket, 1000), 10, 1000)).rejects.toThrow("timeout");
  });
});

describe("values", () => {
  it("reads atoms, numbers, quoted strings with escapes, NIL and nested lists", () => {
    expect(values('FLAGS (\\Seen \\Answered) UID 7 X "a \\"b\\" \\\\ c" NIL (1 (2 (3)) nil) ""')).toEqual([
      "FLAGS", ["\\Seen", "\\Answered"], "UID", "7", "X", '"a "b" \\ c"', null, ["1", ["2", ["3"]], null], '""',
    ]);
  });

  it("keeps a bracketed section with its spaces as one atom", () => {
    expect(values('BODY[HEADER.FIELDS (REFERENCES)] "x" BODY[1]<0> NIL')).toEqual(["BODY[HEADER.FIELDS (REFERENCES)]", '"x"', "BODY[1]<0>", null]);
  });

  it("puts literals in their places, also inside lists", () => {
    const response: RawResponse = { lines: ["* 3 FETCH (UID 9 ENVELOPE (NIL {5}", " NIL) BODY[1] {3}", ")"], literals: [byteStringToBytes("Hallo"), byteStringToBytes("abc")] };
    expect(parseValues(response, 10).map(plain)).toEqual([["UID", "9", "ENVELOPE", [null, '"Hallo"', null], "BODY[1]", '"abc"']]);
  });

  it("refuses an unterminated string and runaway nesting", () => {
    expect(() => values('"open')).toThrow(MailProtocolError);
    expect(() => values("(".repeat(100))).toThrow(MailProtocolError);
  });
});

describe("responses", () => {
  it("tells continuation, tagged, status and data apart, with codes", () => {
    expect(parseResponse(raw("+ go ahead"))).toEqual({ kind: "continuation" });
    expect(parseResponse(raw("a1 NO [AUTHENTICATIONFAILED] Invalid credentials"))).toEqual({
      kind: "tagged", tag: "a1", status: "NO", code: "AUTHENTICATIONFAILED", text: "Invalid credentials",
    });
    expect(parseResponse(raw("* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR] ready"))).toEqual({ kind: "status", status: "OK", code: "CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR" });
    expect(parseResponse(raw("* BYE idle too long"))).toEqual({ kind: "status", status: "BYE", code: null });
    expect(parseResponse(raw("* 12 EXISTS"))).toEqual({ kind: "data", name: "EXISTS", number: 12, values: [] });
    expect(parseResponse(raw("* SEARCH 3 4 9"))).toEqual({ kind: "data", name: "SEARCH", number: null, values: ["3", "4", "9"] });
  });

  it("refuses a tagged line without a status", () => {
    expect(() => parseResponse(raw("a1 MAYBE"))).toThrow(MailProtocolError);
  });
});

describe("FETCH, ENVELOPE and BODYSTRUCTURE", () => {
  const ENVELOPE = '("Wed, 11 Nov 2026 09:05:00 +0100" "=?utf-8?Q?=C3=9Cbung_3?=" (("=?utf-8?B?RXJpa2EgTXVzdGVyZnJhdQ==?=" NIL "erika" "example.org")) ' +
    '((NIL NIL "erika" "example.org")) ((NIL NIL "antwort" "example.org")) (("Max Muster" NIL "max" "example.com")(NIL NIL "team" NIL)' +
    '(NIL NIL "a" "example.com")(NIL NIL NIL NIL)) NIL NIL "<parent@example.org>" "<id-1@example.org>")';

  it("reads a FETCH with envelope, flags, date, size and a body section", () => {
    const response = parseResponse({
      lines: [`* 4 FETCH (UID 41 FLAGS (\\Seen $Junk) INTERNALDATE " 1-Nov-2026 09:05:00 +0100" RFC822.SIZE 2048 ENVELOPE ${ENVELOPE} BODY[1] {4}`, ")"],
      literals: [byteStringToBytes("Text")],
    });
    if (response.kind !== "data") throw new Error("not data");
    const mail = fetchedMail(response.number ?? 0, response.values);
    expect([mail.sequence, mail.uid, mail.flags, mail.size, mail.internalDate]).toEqual([4, 41, ["\\seen", "$junk"], 2048, Date.UTC(2026, 10, 1, 8, 5)]);
    expect(mail.envelope).toEqual({
      subject: "Übung 3",
      from: [{ name: "Erika Musterfrau", address: "erika@example.org" }],
      replyTo: [{ name: null, address: "antwort@example.org" }],
      to: [{ name: "Max Muster", address: "max@example.com" }, { name: null, address: "a@example.com" }],
      cc: [],
      inReplyTo: "<parent@example.org>",
      messageId: "<id-1@example.org>",
    });
    expect(bytesToByteString(mail.sections.get("BODY[1]") ?? new Uint8Array())).toBe("Text");
  });

  it("reads INTERNALDATE with its offset", () => {
    expect(parseInternalDate("11-Nov-2026 09:05:00 +0100")).toBe(Date.UTC(2026, 10, 11, 8, 5));
    expect(parseInternalDate("01-Jul-2026 23:30:15 -0400")).toBe(Date.UTC(2026, 6, 2, 3, 30, 15));
    expect(parseInternalDate("yesterday")).toBeNull();
  });

  it("reads multipart/alternative: plain chosen, HTML no attachment", () => {
    const body = structure('(("text" "plain" ("charset" "utf-8" "format" "flowed") NIL NIL "quoted-printable" 120 4 NIL NIL NIL NIL)' +
      '("text" "html" ("charset" "utf-8") NIL NIL "quoted-printable" 900 20 NIL NIL NIL NIL) "alternative" ("boundary" "b1") NIL NIL NIL)');
    expect(body.type).toBe("multipart/alternative");
    expect(body.children.map((child) => [child.part, child.type, child.encoding, child.size])).toEqual([
      ["1", "text/plain", "quoted-printable", 120], ["2", "text/html", "quoted-printable", 900],
    ]);
    expect(chooseBody(body)).toMatchObject({ source: "plain", part: { part: "1", params: new Map([["charset", "utf-8"], ["format", "flowed"]]) } });
    expect(hasAttachments(body)).toBe(false);
  });

  it("reads mixed with related HTML, attachments with RFC 2231 and RFC 2047 names, and an attached mail", () => {
    const body = structure(
      "(" +
        '(("text" "html" ("charset" "iso-8859-1") NIL NIL "quoted-printable" 500 10 NIL NIL NIL NIL)' +
        '("image" "png" ("name" "image001.png") "<image001@example.org>" NIL "base64" 4000 NIL ("inline" ("filename" "image001.png")) NIL NIL) "related" NIL NIL NIL NIL)' +
        '("application" "pdf" ("name*" "utf-8\'\'%C3%9Cbungsblatt%203.pdf") NIL NIL "base64" 136000 NIL ("attachment" ("filename*0*" "utf-8\'\'%C3%9Cbungs" "filename*1*" "blatt%203.pdf")) NIL NIL)' +
        '("application" "octet-stream" ("name" "=?utf-8?B?TMO2c3VuZy5kb2N4?=") NIL NIL "base64" 2000 NIL ("attachment" NIL) NIL NIL)' +
        `("message" "rfc822" NIL NIL NIL "7bit" 3000 ${ENVELOPE} ("text" "plain" ("charset" "utf-8") NIL NIL "7bit" 10 1 NIL NIL NIL NIL) 40 NIL NIL NIL NIL)` +
        '("text" "plain" ("charset" "us-ascii") NIL NIL "7bit" 50 2 NIL NIL NIL NIL)' +
        ' "mixed" ("boundary" "b0") NIL NIL NIL)',
    );
    const choice = chooseBody(body);
    expect([choice.source, choice.part?.part]).toEqual(["html", "1.1"]);
    expect(attachmentsOf(body, choice.part)).toEqual([
      { part: "1.2", fileName: "image001.png", mimeType: "image/png", encodedSize: 4000 },
      { part: "2", fileName: "Übungsblatt 3.pdf", mimeType: "application/pdf", encodedSize: 136000 },
      { part: "3", fileName: "Lösung.docx", mimeType: "application/octet-stream", encodedSize: 2000 },
      { part: "4", fileName: "Übung 3.eml", mimeType: "message/rfc822", encodedSize: 3000 },
      { part: "5", fileName: "attachment-5.txt", mimeType: "text/plain", encodedSize: 50 },
    ]);
    expect(findPart(body, "4")?.type).toBe("message/rfc822");
    expect(findPart(body, "4.1")).toBeNull();
    expect(findPart(body, "1")).toBeNull();
  });

  it("numbers a single part as 1 and finds no body in a mail of only an attachment", () => {
    const single = structure('("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "8BIT" 42 3 NIL NIL NIL NIL)');
    expect([single.part, single.type, single.encoding]).toEqual(["1", "text/plain", "8bit"]);
    const pdfOnly = structure('("application" "pdf" NIL NIL NIL "base64" 900 NIL ("attachment" NIL) NIL NIL)');
    expect(chooseBody(pdfOnly)).toEqual({ part: null, source: "none" });
    expect(attachmentsOf(pdfOnly, null)).toEqual([{ part: "1", fileName: "attachment-1.pdf", mimeType: "application/pdf", encodedSize: 900 }]);
  });

  it("makes a safe file name of a hostile one", () => {
    const body = structure('("application" "pdf" ("name" "../../etc/pass:wd .pdf") NIL NIL "base64" 9 NIL NIL NIL NIL)');
    expect(attachmentsOf(body, null)[0]?.fileName).toBe("-..-etc-pass-wd.pdf");
  });

  it("refuses a BODYSTRUCTURE it can't read instead of guessing", () => {
    expect(() => structure('("text" "plain" NIL NIL NIL "7bit")')).toThrow(MailProtocolError);
    expect(() => structure("NIL")).toThrow(MailProtocolError);
  });

  it("reads References from a header section", () => {
    expect(referencesOf(utf8Encode("References: <a@example.org>\r\n <b@example.org> <c@example.org>\r\n\r\n"))).toEqual([
      "<a@example.org>", "<b@example.org>", "<c@example.org>",
    ]);
    expect(referencesOf(null)).toEqual([]);
  });

  it("writes UID sets compactly", () => {
    expect(uidSet([9, 3, 4, 5, 12, 11, 4])).toBe("3:5,9,11:12");
  });
});
