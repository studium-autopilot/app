import { fakeMail } from "../../../../../packages/uni/src/mail/testing";
import { afterEach, describe, expect, it } from "vitest";
import { mailRig, type MailRig } from "./testing/mailRig";

const DRAFT = {
  from: null,
  to: [],
  cc: [],
  bcc: [],
  subject: "Lerngruppe",
  text: "Hallo Lena",
  inReplyTo: null,
  references: [],
  attachments: [],
};

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

describe("the Postfach's changes in the Windows app", () => {
  it("search, unread, delete, taking back, all read, further folders and drafts pass the main process's write guard", async () => {
    const folders = {
      INBOX: [1, 2, 3].map((uid) => fakeMail(uid)),
      "Mail/sent": [],
      "Mail/drafts": [],
      "Mail/trash": [],
      "Mail/Praktikum": [],
    };
    rig = await mailRig({ imap: { folders } });
    const mailbox = rig.mailbox();
    const found = await mailbox.search("inbox", "Übung", { count: 10 });
    expect(found.kind).toBe("ok");
    const listed = await mailbox.list("inbox", { count: 10 });
    const mail = listed.kind === "ok" ? listed.value.mails.find((m) => m.uid === 2) : undefined;
    expect(await mailbox.mark([mail!], "seen", false)).toEqual({ kind: "ok", value: null });
    const deleted = await mailbox.move([mail!], "trash");
    expect(folders.INBOX.map((m) => m.uid)).toEqual([1, 3]);
    expect(folders["Mail/trash"]).toHaveLength(1);
    const undo = deleted.kind === "ok" ? deleted.value : null;
    expect((await mailbox.takeBack(undo!)).kind).toBe("ok");
    expect(folders.INBOX).toHaveLength(3);

    expect((await mailbox.markAllSeen("inbox")).kind).toBe("ok");
    expect(folders.INBOX.every((m) => m.flags.includes("\\Seen"))).toBe(true);
    const named = await mailbox.folders();
    const own = named.kind === "ok" ? named.value.find((f) => f.folder.startsWith("box:"))?.folder : undefined;
    const again = await mailbox.list("inbox", { count: 10 });
    const all = again.kind === "ok" ? again.value.mails : [];
    expect((await mailbox.previews(all)).kind).toBe("ok");
    expect((await mailbox.move(all.slice(0, 2), own!)).kind).toBe("ok");
    expect(folders["Mail/Praktikum"]).toHaveLength(2);
    expect((await mailbox.saveDraft(DRAFT, null)).kind).toBe("ok");
    expect(folders["Mail/drafts"]).toHaveLength(1);
    await mailbox.close();
  });
});
