import { berlinToUtc, type Clock } from "@studium-autopilot/core";
import type { MailFolder, OutgoingMail } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { createDemoMailbox, SLOW_SEND_MS } from "./mailbox";

// The web harness's `saMail` scenarios (docs/demo.md › Scenarios).
const clock: Clock = { now: () => berlinToUtc("2026-11-16", 10 * 60) };

const mail: OutgoingMail = {
  from: { name: "Alex Beispiel", address: "alex.beispiel@student.example.org" },
  to: [{ name: null, address: "anna@example.org" }],
  cc: [],
  bcc: [],
  subject: "Betreff Test",
  text: "Hallo Anna",
  inReplyTo: null,
  references: [],
  attachments: [],
};

async function uids(box: ReturnType<typeof createDemoMailbox>, folder: MailFolder): Promise<number[]> {
  const page = await box.list(folder, { count: 50 });
  if (page.kind !== "ok") throw new Error(page.kind);
  return page.value.mails.map((m) => m.uid);
}

describe("the demo mailbox's scenarios", () => {
  it("empty has no mail in any folder", async () => {
    const box = createDemoMailbox({ clock, scenario: "empty" });
    for (const folder of ["inbox", "sent", "drafts"] as const) expect(await uids(box, folder), folder).toEqual([]);
  });

  it("edge adds a mail without a sender whose text has a mailto link, and keeps the eight", async () => {
    const box = createDemoMailbox({ clock, scenario: "edge" });
    expect(await uids(box, "inbox")).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
    const opened = await box.open("inbox", 109);
    if (opened.kind !== "ok") throw new Error(opened.kind);
    expect(opened.value.summary.from).toBeNull();
    const hrefs = opened.value.blocks.flatMap((block) => ("spans" in block ? block.spans.map((span) => span.href) : []));
    expect(hrefs).toContain("mailto:sekretariat@wiwi.example.org");
    expect(await uids(createDemoMailbox({ clock }), "inbox")).not.toContain(109);
  });

  it("slow waits before it sends; without a sleep it sends at once", async () => {
    const waits: number[] = [];
    const box = createDemoMailbox({ clock, scenario: "slow", sleep: async (ms) => void waits.push(ms) });
    expect(await box.send(mail)).toEqual({ kind: "ok", value: { savedToSent: true } });
    expect(waits).toEqual([SLOW_SEND_MS]);
    expect((await uids(box, "sent"))[0]).toBe(200);
    const plain: number[] = [];
    await createDemoMailbox({ clock, sleep: async (ms) => void plain.push(ms) }).send(mail);
    expect(plain).toEqual([]);
  });

  it("no-copy sends without the copy under Gesendet", async () => {
    const box = createDemoMailbox({ clock, scenario: "no-copy" });
    expect(await box.send(mail)).toEqual({ kind: "ok", value: { savedToSent: false } });
    expect(await uids(box, "sent")).toEqual([12, 11]);
  });

  it("fails is refused by the server: nothing sent, nothing answered", async () => {
    const box = createDemoMailbox({ clock, scenario: "fails" });
    const original = await box.open("inbox", 108);
    if (original.kind !== "ok") throw new Error(original.kind);
    expect(await box.send({ ...mail, inReplyTo: original.value.messageId })).toEqual({ kind: "refused", code: "554" });
    expect(await uids(box, "sent")).toEqual([12, 11]);
    const inbox = await box.list("inbox", { count: 1 });
    expect(inbox.kind === "ok" && inbox.value.mails[0]?.answered).toBe(false);
  });
});
