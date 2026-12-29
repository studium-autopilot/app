import {
  replyReferences,
  type DraftMail,
  type Mailbox,
  type MailFolder,
  type MailResult,
} from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { MailScenario } from "../scenario";
import { createDemoMailbox } from "./mailbox";
import { plainText, typedBlocks } from "./stored";

/** Monday, 16.11.2026, 13:00 UTC. */
const clock = { now: () => Date.UTC(2026, 10, 16, 13) };
const demo = (scenario?: MailScenario): Mailbox => createDemoMailbox({ clock, ...(scenario ? { scenario } : {}) });

function ok<T>(result: MailResult<T>): T {
  if (result.kind !== "ok") throw new Error(`not ok: ${result.kind}`);
  return result.value;
}
const TUTORIAL = "Tutorium B180 fällt am Freitag aus";
const uidOf = async (mailbox: Mailbox, folder: MailFolder, subject: string) =>
  ok(await mailbox.list(folder, { count: 600 })).mails.find((mail) => mail.subject === subject)!.uid;
const draft = (change: Partial<DraftMail>): DraftMail => ({
  from: null,
  to: [],
  cc: [],
  bcc: [],
  subject: "Frage",
  text: "Hallo",
  inReplyTo: null,
  references: [],
  attachments: [],
  ...change,
});

describe("the demo's conversations", () => {
  it("keep every mail once an answer is answered", async () => {
    const mailbox = demo();
    const answer = ok(await mailbox.open("sent", await uidOf(mailbox, "sent", `Re: ${TUTORIAL}`)));
    const [from] = ok(await mailbox.senderAddresses());
    ok(await mailbox.send({ ...draft({ subject: "Noch etwas", ...replyReferences(answer) }), from: from! }));
    const sent = ok(await mailbox.open("sent", await uidOf(mailbox, "sent", "Noch etwas")));
    expect(sent.references).toEqual([...answer.references, answer.messageId]);
    const first = ok(await mailbox.open("inbox", await uidOf(mailbox, "inbox", TUTORIAL)));
    expect(ok(await mailbox.conversation(first)).map((mail) => mail.subject)).toEqual([
      `Re: ${TUTORIAL}`,
      "Noch etwas",
    ]);
  });

  it("hold together in the large mailbox too", async () => {
    const mailbox = demo("many");
    const first = ok(await mailbox.open("inbox", await uidOf(mailbox, "inbox", TUTORIAL)));
    expect(ok(await mailbox.conversation(first)).map((mail) => mail.subject)).toEqual([`Re: ${TUTORIAL}`]);
  });
});

describe("the demo's drafts", () => {
  it("leave the old version where it is when there is no trash", async () => {
    const mailbox = demo("no-trash");
    const before = ok(await mailbox.list("drafts", { count: 50 })).total;
    const old = ok(await mailbox.saveDraft(draft({}), null));
    ok(await mailbox.saveDraft(draft({ text: "Hallo Erika" }), old));
    expect(ok(await mailbox.list("drafts", { count: 50 })).total).toBe(before + 2);
  });

  it("keep how deep a line is quoted", () => {
    const blocks = typedBlocks("Neu\n\n> alt\n>> älter\n> > auch");
    expect(blocks.map((block) => (block.kind === "quote" ? block.depth : 0))).toEqual([0, 1, 2, 2]);
    expect(plainText(blocks)).toBe("Neu\n\n> alt\n\n> > älter\n\n> > auch");
  });
});
