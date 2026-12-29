import { describe, expect, it } from "vitest";
import { base64Decode, bytesToByteString } from "./bytes";
import { composeMail, rfc5322Date } from "./compose";
import { decodeHeader } from "./encodedWords";
import { MailProtocolError } from "./failure";
import { forwardSubject, replyRecipients, replySubject } from "./replies";
import { START } from "./testing";
import type { MailMessage, OutgoingMail } from "./types";

const deps = { clock: { now: () => START }, random: () => 0.5 };
const MAX = { name: "Max Muster", address: "max@example.com" };
const ERIKA = { name: "Erika Musterfrau", address: "erika@example.org" };

function outgoing(change: Partial<OutgoingMail> = {}): OutgoingMail {
  return {
    from: MAX,
    to: [ERIKA],
    cc: [],
    bcc: [{ name: null, address: "geheim@example.net" }],
    subject: "Frage zum Blatt",
    text: "Hallo Erika,\n\nGrüße\n",
    inReplyTo: null,
    references: [],
    attachments: [],
    ...change,
  };
}

describe("composeMail and replies", () => {
  it("composes multipart mail with encoded headers/attachments, CRLF only, no Bcc leak, and Berlin date", () => {
    const pdf = Uint8Array.from({ length: 120 }, (_, i) => i & 0xff);
    const text = bytesToByteString(
      composeMail(
        outgoing({
          subject: "Rückfrage – Übungsblatt 3",
          attachments: [{ fileName: "Lösung.pdf", mimeType: "Application/PDF", bytes: pdf }],
        }),
        deps,
      ),
    );
    expect(text).not.toMatch(/[^\r]\n/);
    expect(text).not.toContain("geheim@example.net");
    const [head = "", ...rest] = text.split("\r\n\r\n");
    const subj = /^Subject: (.*(?:\r\n[ \t].*)*)/m.exec(head)?.[1] ?? "";
    expect(decodeHeader(subj)).toBe("Rückfrage – Übungsblatt 3");
    const boundary = /boundary="([^"]+)"/.exec(head)?.[1] ?? "";
    const pdfPart = rest.join("\r\n\r\n").split(`--${boundary}`)[2] ?? "";
    expect(base64Decode(pdfPart.split("\r\n\r\n")[1] ?? "")).toEqual(pdf);
    expect(rfc5322Date(Date.UTC(2026, 6, 1, 10, 0, 7))).toBe("Wed, 1 Jul 2026 12:00:07 +0200");
  });

  it("prevents CRLF header injection in subjects, names and addresses", () => {
    const text = bytesToByteString(
      composeMail(
        outgoing({
          subject: "Hallo\r\nBcc: alle@example.org",
          from: { name: "Max\nX-Evil: 1", address: "max@example.com" },
        }),
        deps,
      ),
    );
    expect(text).not.toMatch(/^(Bcc|X-Evil):/m);
    expect(() =>
      composeMail(outgoing({ to: [{ name: null, address: "erika@example.org\r\nBcc: alle@example.org" }] }), deps),
    ).toThrow(MailProtocolError);
  });

  it("computes reply/reply-all recipients and normalized Re:/Fwd: subjects", () => {
    const msg: MailMessage = {
      summary: {
        uid: 1,
        folder: "inbox",
        generation: 7,
        from: ERIKA,
        to: [MAX, { name: null, address: "kurs@example.org" }],
        subject: "Blatt 3",
        receivedAt: START,
        seen: true,
        answered: false,
        forwarded: false,
        flagged: false,
        hasAttachments: false,
        size: 1,
        textPart: null,
      },
      cc: [
        { name: null, address: "tutor@example.org" },
        { name: null, address: "MAX@example.com" },
      ],
      bcc: [],
      replyTo: [],
      messageId: "<m1@example.org>",
      inReplyTo: null,
      references: [],
      source: "plain",
      blocks: [],
      text: "",
      attachments: [],
      unsubscribe: null,
    };
    expect(replyRecipients(msg, "reply", [MAX])).toEqual({ to: [ERIKA], cc: [] });
    expect(replyRecipients(msg, "reply-all", [MAX])).toEqual({
      to: [ERIKA, { name: null, address: "kurs@example.org" }],
      cc: [{ name: null, address: "tutor@example.org" }],
    });
    expect(["Blatt 3", "AW: Re: Blatt 3"].map(replySubject)).toEqual(["Re: Blatt 3", "Re: Blatt 3"]);
    expect(["Blatt 3", "WG: Fwd: Blatt 3"].map(forwardSubject)).toEqual(["Fwd: Blatt 3", "Fwd: Blatt 3"]);
  });
});
