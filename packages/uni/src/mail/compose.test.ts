import { describe, expect, it } from "vitest";
import { base64Decode, bytesToByteString, utf8Decode, utf8Encode } from "./bytes";
import { composeMail, rfc5322Date } from "./compose";
import { decodeHeader } from "./encodedWords";
import { MailProtocolError } from "./failure";
import { decodeParams } from "./headerParams";
import { forwardSubject, replyRecipients, replyReferences, replySubject } from "./replies";
import { START } from "./testing";
import type { MailMessage, OutgoingMail } from "./types";

const deps = { clock: { now: () => START }, random: () => 0.5 };
const MAX = { name: "Max Muster", address: "max@example.com" };
const ERIKA = { name: "Erika Musterfrau", address: "erika@example.org" };

function outgoing(change: Partial<OutgoingMail> = {}): OutgoingMail {
  return {
    from: MAX, to: [ERIKA], cc: [], bcc: [{ name: null, address: "geheim@example.net" }], subject: "Frage zum Blatt",
    text: "Hallo Erika,\n\nkurze Frage.\n.\nMax\n", inReplyTo: null, references: [], attachments: [], ...change,
  };
}

describe("composeMail", () => {
  it("writes a plain mail byte for byte", () => {
    expect(bytesToByteString(composeMail(outgoing(), deps))).toBe([
      "Date: Wed, 11 Nov 2026 10:00:00 +0100",
      "From: Max Muster <max@example.com>",
      "To: Erika Musterfrau <erika@example.org>",
      "Subject: Frage zum Blatt",
      "Message-ID: <80000000800000008000000080000000@uni-tuebingen.de>",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Hallo Erika,",
      "",
      "kurze Frage.",
      ".",
      "Max",
      "",
    ].join("\r\n"));
  });

  it("writes Berlin time with the summer offset", () => {
    expect(rfc5322Date(Date.UTC(2026, 6, 1, 10, 0, 7))).toBe("Wed, 1 Jul 2026 12:00:07 +0200");
    expect(rfc5322Date(Date.UTC(2026, 9, 25, 0, 59, 59))).toBe("Sun, 25 Oct 2026 02:59:59 +0200");
    expect(rfc5322Date(Date.UTC(2026, 9, 25, 1, 0, 0))).toBe("Sun, 25 Oct 2026 02:00:00 +0100");
  });

  it("encodes non-ASCII names, subject and file names, with base64 attachments and CRLF only", () => {
    const pdf = Uint8Array.from({ length: 300 }, (_, i) => i & 0xff);
    const bytes = composeMail(outgoing({
      from: { name: "Jürgen Ölmann", address: "j@example.org" },
      to: [ERIKA, { name: "Muster, Max", address: "max@example.com" }, { name: null, address: "c@example.com" }],
      cc: [{ name: "Team \"Klausur\"", address: "team@example.org" }],
      subject: "Rückfrage zur Prüfung – Übungsblatt 3 für Mikroökonomik, bitte bis Freitag ansehen",
      text: "Grüße\n",
      inReplyTo: "<m7@example.org>",
      references: ["<r1@example.org>", "<m7@example.org>", "bad id"],
      attachments: [{ fileName: "Lösung Übungsblatt 3.pdf", mimeType: "Application/PDF", bytes: pdf }, { fileName: "a.bin", mimeType: "nonsense", bytes: utf8Encode("x") }],
    }), deps);
    const text = bytesToByteString(bytes);
    expect(text).not.toMatch(/[^\r]\n/);
    expect(text).not.toMatch(/^Bcc:/im);
    expect(text).not.toContain("geheim@example.net");
    const [head = "", ...rest] = text.split("\r\n\r\n");
    const header = (name: string) => new RegExp(`^${name}: (.*(?:\\r\\n[ \\t].*)*)`, "m").exec(head)?.[1] ?? "";
    expect(decodeHeader(header("Subject"))).toBe("Rückfrage zur Prüfung – Übungsblatt 3 für Mikroökonomik, bitte bis Freitag ansehen");
    expect(decodeHeader(header("From"))).toBe("Jürgen Ölmann <j@example.org>");
    expect(header("To").replace(/\r\n /g, " ")).toBe('Erika Musterfrau <erika@example.org>, "Muster, Max" <max@example.com>, c@example.com');
    expect(header("Cc")).toBe('"Team \\"Klausur\\"" <team@example.org>');
    expect([header("In-Reply-To"), header("References").replace(/\r\n /g, " ")]).toEqual(["<m7@example.org>", "<r1@example.org> <m7@example.org>"]);
    expect(head.split("\r\n").every((line) => line.length <= 78)).toBe(true);
    const boundary = /boundary="([^"]+)"/.exec(head)?.[1] ?? "";
    expect(boundary).toBe("=_800000008000000080000000");
    const body = rest.join("\r\n\r\n");
    const parts = body.split(`--${boundary}`);
    expect(parts.at(-1)).toBe("--\r\n");
    const pdfPart = parts[2] ?? "";
    expect(pdfPart).toContain("Content-Type: application/pdf;");
    const params = [...pdfPart.matchAll(/(filename\*\d*\*?)=([^;\r\n]+)/g)].map((match) => [match[1] ?? "", match[2] ?? ""] as const);
    expect(decodeParams(params).get("filename")).toBe("Lösung Übungsblatt 3.pdf");
    const encoded = pdfPart.split("\r\n\r\n")[1] ?? "";
    expect(encoded.split("\r\n").every((line) => line.length <= 76)).toBe(true);
    expect(base64Decode(encoded)).toEqual(pdf);
    expect(parts[3]).toContain("Content-Type: application/octet-stream;");
    expect(utf8Decode(bytes).includes("Grüße")).toBe(false); // quoted-printable, not raw UTF-8
    expect(text).toContain("Gr=C3=BC=C3=9Fe");
  });

  it("keeps header injection out: line breaks in a subject or name become spaces", () => {
    const text = bytesToByteString(composeMail(outgoing({ subject: "Hallo\r\nBcc: alle@example.org", from: { name: "Max\nX-Evil: 1", address: "max@example.com" } }), deps));
    expect(text).toContain("Subject: Hallo Bcc: alle@example.org\r\n");
    expect(text).toContain('From: "Max X-Evil: 1" <max@example.com>\r\n');
    expect(text).not.toMatch(/^(Bcc|X-Evil):/m);
  });

  it("refuses an address that isn't valid itself, so a line break can't start a header", () => {
    const evil = { name: null, address: "erika@example.org\r\nBcc: alle@example.org" };
    expect(() => composeMail(outgoing({ to: [evil] }), deps)).toThrow(MailProtocolError);
    expect(() => composeMail(outgoing({ from: { name: "Max", address: "max@example.com>" } }), deps)).toThrow(MailProtocolError);
  });
});

describe("replies", () => {
  const message = (change: Partial<MailMessage["summary"]> & { cc?: MailMessage["cc"]; replyTo?: MailMessage["replyTo"] } = {}): MailMessage => ({
    summary: {
      uid: 1, folder: "inbox", from: ERIKA, to: [MAX, { name: null, address: "kurs@example.org" }], subject: "Blatt 3", receivedAt: START,
      seen: true, answered: false, flagged: false, hasAttachments: false, size: 1, ...change,
    },
    cc: change.cc ?? [{ name: null, address: "tutor@example.org" }, { name: null, address: "MAX@example.com" }],
    replyTo: change.replyTo ?? [],
    messageId: "<m1@example.org>",
    references: ["<r0@example.org>", "<m1@example.org>"],
    source: "plain", blocks: [], text: "", attachments: [],
  });
  const own = [MAX];

  it("answers the sender, or Reply-To, and all others for reply-all, never oneself", () => {
    expect(replyRecipients(message(), "reply", own)).toEqual({ to: [ERIKA], cc: [] });
    expect(replyRecipients(message({ replyTo: [{ name: "Liste", address: "liste@example.org" }] }), "reply", own).to).toEqual([{ name: "Liste", address: "liste@example.org" }]);
    expect(replyRecipients(message(), "reply-all", own)).toEqual({
      to: [ERIKA, { name: null, address: "kurs@example.org" }],
      cc: [{ name: null, address: "tutor@example.org" }],
    });
  });

  it("answers one's own mail to its recipients, and a note to oneself to oneself", () => {
    expect(replyRecipients(message({ from: MAX }), "reply", own).to).toEqual([{ name: null, address: "kurs@example.org" }]);
    expect(replyRecipients(message({ from: MAX, to: [MAX] }), "reply", own).to).toEqual([MAX]);
  });

  it("writes Re: and Fwd: once", () => {
    expect(["Blatt 3", "Re: Blatt 3", "AW: Re: RE: Blatt 3", "Re[2]: Blatt 3", "  aw:Blatt 3", ""].map(replySubject))
      .toEqual(["Re: Blatt 3", "Re: Blatt 3", "Re: Blatt 3", "Re: Blatt 3", "Re: Blatt 3", "Re:"]);
    expect(["Blatt 3", "WG: Blatt 3", "Fwd: Fw: Blatt 3", "Re: Blatt 3"].map(forwardSubject)).toEqual(["Fwd: Blatt 3", "Fwd: Blatt 3", "Fwd: Blatt 3", "Fwd: Re: Blatt 3"]);
  });

  it("threads a reply under the original", () => {
    expect(replyReferences(message())).toEqual({ inReplyTo: "<m1@example.org>", references: ["<r0@example.org>", "<m1@example.org>"] });
  });
});
