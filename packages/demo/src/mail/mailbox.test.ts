import { berlinToUtc, type Clock } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { createDemoMailbox } from "./mailbox";

const clock: Clock = { now: () => berlinToUtc("2026-11-11", 10 * 60) };

describe("demo mailbox", () => {
  it("lists the inbox newest first, in pages", async () => {
    const box = createDemoMailbox({ clock });
    const first = await box.list("inbox", { count: 5 });
    if (first.kind !== "ok") throw new Error(first.kind);
    expect(first.value.mails.map((m) => m.uid)).toEqual([108, 107, 106, 105, 104]);
    expect(first.value.total).toBe(8);
    expect(first.value.unseen).toBe(3);
    expect(first.value.older).toBe(104);
    const second = await box.list("inbox", { before: first.value.older, count: 5 });
    if (second.kind !== "ok") throw new Error(second.kind);
    expect(second.value.mails.map((m) => m.uid)).toEqual([103, 102, 101]);
    expect(second.value.older).toBeNull();
  });

  it("puts today's mails before now, whatever the time of day", async () => {
    const early: Clock = { now: () => berlinToUtc("2026-11-11", 6 * 60) };
    const page = await createDemoMailbox({ clock: early }).list("inbox", { count: 2 });
    if (page.kind !== "ok") throw new Error(page.kind);
    for (const mail of page.value.mails) expect(mail.receivedAt).toBeLessThan(early.now());
  });

  it("marks an opened inbox mail as read and serves its attachment as a PDF", async () => {
    const box = createDemoMailbox({ clock });
    const opened = await box.open("inbox", 106);
    if (opened.kind !== "ok") throw new Error(opened.kind);
    expect(opened.value.attachments).toHaveLength(1);
    const bytes = await box.attachment("inbox", 106, opened.value.attachments[0]!.part);
    if (bytes.kind !== "ok") throw new Error(bytes.kind);
    expect(String.fromCharCode(...bytes.value.slice(0, 5))).toBe("%PDF-");
    const page = await box.list("inbox", { count: 3 });
    if (page.kind !== "ok") throw new Error(page.kind);
    expect(page.value.mails.find((m) => m.uid === 106)?.seen).toBe(true);
    expect(page.value.unseen).toBe(2);
  });

  it("keeps a sent mail in the sent folder and marks the answered mail", async () => {
    const box = createDemoMailbox({ clock });
    const original = await box.open("inbox", 108);
    if (original.kind !== "ok") throw new Error(original.kind);
    const sent = await box.send({
      from: { name: "Alex Beispiel", address: "alex.beispiel@student.example.org" },
      to: [{ name: null, address: "fachschaft@wiwi.example.org" }],
      cc: [],
      bcc: [],
      subject: "Re: Einladung",
      text: "Ich komme gern.\n\nAlex",
      inReplyTo: original.value.messageId,
      references: [],
      attachments: [],
    });
    expect(sent).toEqual({ kind: "ok", value: { savedToSent: true } });
    const page = await box.list("sent", { count: 10 });
    if (page.kind !== "ok") throw new Error(page.kind);
    expect(page.value.mails[0]?.subject).toBe("Re: Einladung");
    const inbox = await box.list("inbox", { count: 1 });
    if (inbox.kind !== "ok") throw new Error(inbox.kind);
    expect(inbox.value.mails[0]?.answered).toBe(true);
  });

  it("says not-found for a mail that isn't there", async () => {
    expect(await createDemoMailbox({ clock }).open("inbox", 9999)).toEqual({ kind: "not-found" });
  });
});
