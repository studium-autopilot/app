import { describe, expect, it } from "vitest";
import { attachmentsOf, chooseBody, findPart } from "./bodyParts";
import { byteStringToBytes, bytesToByteString, utf8Encode } from "./bytes";
import { MailProtocolError } from "./failure";
import { bodyStructureOf, fetchedMail, referencesOf } from "./imapFetch";
import { parseResponse, parseValues, type ImapValue } from "./imapParse";
import { createByteReader, readResponse, type RawResponse } from "./imapReader";
import type { MailSocket } from "./types";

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
const structure = (text: string) => bodyStructureOf(parseValues(raw(text), 0)[0] as ImapValue);

describe("IMAP framing and parsing", () => {
  it("reads literals across chunk boundaries and enforces line/literal limits", async () => {
    const reader = createByteReader(
      chunkSocket(["* 1 FETCH (BODY[1] {1", "1}\r\nhello", " world)\r\na1 OK fine\r\n"]),
      1000,
    );
    const first = await readResponse(reader, 1000, 1000);
    expect(first?.literals.map((b) => bytesToByteString(b))).toEqual(["hello world"]);
    expect((await readResponse(reader, 1000, 1000))?.lines).toEqual(["a1 OK fine"]);
    await expect(
      readResponse(createByteReader(chunkSocket(["* 1 FETCH (BODY[1] {5000}\r\n"]), 1000), 1000, 1000),
    ).rejects.toThrow(MailProtocolError);
    await expect(
      readResponse(createByteReader(chunkSocket(["x".repeat(600), "y".repeat(600)]), 1000), 1000, 1000),
    ).rejects.toThrow(MailProtocolError);
    expect(() => parseValues(raw("(".repeat(100)), 0)).toThrow(MailProtocolError);
  });

  it("parses FETCH envelope/flags/body, BODYSTRUCTURE attachments with safe filenames, and fails closed on invalid input", () => {
    const env =
      '("Wed, 11 Nov 2026 09:05:00 +0100" "=?utf-8?Q?=C3=9Cbung_3?=" (("=?utf-8?B?RXJpa2EgTXVzdGVyZnJhdQ==?=" NIL "erika" "example.org")) ' +
      '((NIL NIL "erika" "example.org")) ((NIL NIL "antwort" "example.org")) (("Max Muster" NIL "max" "example.com")) NIL NIL "<parent@example.org>" "<id-1@example.org>")';
    const resp = parseResponse({
      lines: [
        `* 4 FETCH (UID 41 FLAGS (\\Seen) INTERNALDATE " 1-Nov-2026 09:05:00 +0100" RFC822.SIZE 2048 ENVELOPE ${env} BODY[1] {4}`,
        ")",
      ],
      literals: [byteStringToBytes("Text")],
    });
    if (resp.kind !== "data") throw new Error("not data");
    const mail = fetchedMail(resp.number ?? 0, resp.values);
    expect([
      mail.uid,
      mail.envelope?.subject,
      mail.envelope?.from[0]?.name,
      bytesToByteString(mail.sections.get("BODY[1]") ?? new Uint8Array()),
    ]).toEqual([41, "Übung 3", "Erika Musterfrau", "Text"]);

    const mixed = structure(
      "(" +
        '(("text" "html" ("charset" "utf-8") NIL NIL "quoted-printable" 500 10 NIL NIL NIL NIL)' +
        '("image" "png" ("name" "img.png") "<c@e>" NIL "base64" 400 NIL ("inline" ("filename" "img.png")) NIL NIL) "related" NIL NIL NIL NIL)' +
        '("application" "pdf" ("name" "../../etc/pass:wd .pdf") NIL NIL "base64" 1360 NIL ("attachment" ("filename*0*" "utf-8\'\'%C3%9Cbungs" "filename*1*" "blatt.pdf")) NIL NIL)' +
        ' "mixed" ("boundary" "b0") NIL NIL NIL)',
    );
    const choice = chooseBody(mixed);
    expect([choice.source, choice.part?.part]).toEqual(["html", "1.1"]);
    expect(attachmentsOf(mixed, choice.part).map((a) => [a.part, a.fileName])).toEqual([
      ["1.2", "img.png"],
      ["2", "Übungsblatt.pdf"],
    ]);
    expect(findPart(mixed, "2")?.type).toBe("application/pdf");

    const hostile = structure(
      '("application" "pdf" ("name" "../../etc/pass:wd .pdf") NIL NIL "base64" 9 NIL NIL NIL NIL)',
    );
    expect(attachmentsOf(hostile, null)[0]?.fileName).toBe("-..-etc-pass-wd.pdf");
    expect(() => structure('("text" "plain" NIL NIL NIL "7bit")')).toThrow(MailProtocolError);
    expect(referencesOf(utf8Encode("References: <a@example.org> <b@example.org>\r\n\r\n"))).toEqual([
      "<a@example.org>",
      "<b@example.org>",
    ]);
  });
});
