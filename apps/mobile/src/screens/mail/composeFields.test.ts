import type { MailMessage } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import {
  changed,
  forgotten,
  ownWords,
  senderChanged,
  startFields,
  threadOf,
  withFiles,
  withoutFile,
  type ComposeFields,
  type ComposeFile,
} from "./composeFields";
import { readMailto } from "./mailto";

const NO_LINK = readMailto("");
const ANNA = { name: "Anna Muster", address: "anna@example.org" };
const ME = { name: "Alex Beispiel", address: "alex@example.org" };
const original = {
  summary: {
    folder: "inbox",
    uid: 5,
    from: ANNA,
    to: [ME],
    subject: "Lerngruppe",
    receivedAt: Date.UTC(2026, 10, 9, 9),
  },
  cc: [],
  bcc: [{ name: null, address: "ben@example.org" }],
  replyTo: [],
  messageId: "<5@example.org>",
  inReplyTo: "<4@example.org>",
  references: ["<4@example.org>"],
  text: "Kommst du?",
  attachments: [{ part: "2", fileName: "Plan.pdf", mimeType: "application/pdf", encodedSize: 400, inline: false }],
} as unknown as MailMessage;
const fields = (patch: Partial<ComposeFields>): ComposeFields => ({
  to: "anna@example.org",
  cc: "",
  bcc: "",
  subject: "Hallo",
  text: "",
  files: [],
  ...patch,
});

describe("what a new mail starts with", () => {
  it("puts the signature above what a reply quotes and leaves room over both", () => {
    const { text, to, subject, files } = startFields("antworten", original, NO_LINK, "Alex");
    expect(text).toMatch(/^\n\n-- \nAlex\n\nAm Montag, 9\. November 2026, 10:00 schrieb Anna Muster:\n> Kommst du\?$/);
    expect([to, subject, files]).toEqual(["Anna Muster <anna@example.org>", "Re: Lerngruppe", []]);
    expect(startFields("antworten", original, NO_LINK, null).text).toMatch(/^\n\nAm Montag/);
  });

  it("takes a draft up as it was stored, its blind copy, files and conversation too", () => {
    const start = startFields("entwurf", original, NO_LINK, "Alex");
    expect(start).toMatchObject({ to: "Alex Beispiel <alex@example.org>", bcc: "ben@example.org", text: "Kommst du?" });
    expect(start.files).toHaveLength(1);
    expect(threadOf("entwurf", original)).toEqual({ inReplyTo: "<4@example.org>", references: ["<4@example.org>"] });
    expect(threadOf("antworten", original).inReplyTo).toBe("<5@example.org>");
    expect(threadOf("weiterleiten", original).inReplyTo).toBeNull();
  });

  it("reads a mailto link whole, and only its known fields", () => {
    const href =
      "mailto:anna@example.org?subject=Sprechstunde%20am%0AMontag&body=Hallo%0D%0AAnna&cc=ben@example.org&attach=C:/x";
    expect(readMailto(href)).toEqual({
      to: "anna@example.org",
      cc: "ben@example.org",
      bcc: "",
      subject: "Sprechstunde am Montag",
      text: "Hallo\nAnna",
    });
    // Broken escapes leave their field out instead of throwing.
    expect(readMailto("mailto:%E0%A4%A?subject=Gut")).toMatchObject({ to: "", subject: "Gut" });
  });
});

describe("closing and sending", () => {
  it("asks only when something the student did would be lost", () => {
    const start = startFields("antworten", original, NO_LINK, "Alex");
    expect(changed(start, { ...start })).toBe(false);
    expect(changed(start, { ...start, text: `Ja!${start.text}` })).toBe(true);
    expect(changed(start, { ...start, to: "" })).toBe(true);
  });

  it("notices a missing subject and an attachment that is only mentioned", () => {
    expect(forgotten(fields({ subject: " ", text: "Anbei der Plan." }))).toEqual(["subject", "attachment"]);
    expect(forgotten(fields({ text: "Im Anhang findest du ihn." }))).toEqual(["attachment"]);
    expect(forgotten(fields({ text: "Ich bin ein Anhänger davon." }))).toEqual([]);
    const picked = { kind: "picked", file: { fileName: "a", mimeType: "b", bytes: new Uint8Array() } } as const;
    expect(forgotten(fields({ text: "Anbei der Plan.", files: [picked] }))).toEqual([]);
  });

  it("doesn't take the quoted mail's words, the forwarded one's or the signature for the student's", () => {
    const reply = "Danke!\n\n-- \nAlex, anbei\n\nAm Montag schrieb Anna:\n> Anbei der Plan.";
    expect(ownWords(reply).trim()).toBe("Danke!");
    expect(forgotten(fields({ text: reply }))).toEqual([]);
    const { text } = startFields("weiterleiten", { ...original, text: "Anbei der Plan." }, NO_LINK, null);
    expect(ownWords(text).trim()).toBe("");
  });
});

describe("changes while something else runs", () => {
  const file = (fileName: string): ComposeFile => ({
    kind: "picked",
    file: { fileName, mimeType: "application/pdf", bytes: new Uint8Array(1) },
  });

  it("adds picked files to the attachments there are now, not to those when the choice began", () => {
    const [plan, sheet] = [file("Plan.pdf"), file("Blatt.pdf")];
    const removed = withoutFile(fields({ files: [plan] }), plan);
    expect(withFiles(removed, [sheet]).files).toEqual([sheet]);
  });

  it("asks before another sender written into a draft is lost, not for an empty new mail", () => {
    expect(senderChanged("entwurf", "alex@example.org", "a.beispiel@example.org")).toBe(true);
    expect(senderChanged("entwurf", "alex@example.org", "alex@example.org ")).toBe(false);
    expect(senderChanged("neu", "alex@example.org", "a.beispiel@example.org")).toBe(false);
  });
});

describe("a mailto link", () => {
  it("may escape its fields' names too", () => {
    expect(readMailto("mailto:a@example.org?%73ubject=Test&%62ody=Hallo&%E0%A4%A=x")).toMatchObject({
      to: "a@example.org",
      subject: "Test",
      text: "Hallo",
    });
  });
});
