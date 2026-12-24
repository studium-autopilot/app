import { fakeMail } from "../../../../../packages/uni/src/mail/testing";
import { afterEach, describe, expect, it } from "vitest";
import { mailRig, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

describe("the Postfach's changes in the Windows app", () => {
  it("search, unread, delete and taking back pass the main process's write guard", async () => {
    const folders = {
      INBOX: [1, 2, 3].map((uid) => fakeMail(uid)),
      "Mail/sent": [],
      "Mail/drafts": [],
      "Mail/trash": [],
    };
    rig = await mailRig({ imap: { folders } });
    const mailbox = rig.mailbox();
    const found = await mailbox.search("inbox", "Übung", { count: 10 });
    expect(found.kind).toBe("ok");
    const listed = await mailbox.list("inbox", { count: 10 });
    const mail = listed.kind === "ok" ? listed.value.mails.find((m) => m.uid === 2) : undefined;
    expect(await mailbox.mark(mail!, "seen", false)).toEqual({ kind: "ok", value: null });
    const deleted = await mailbox.remove(mail!);
    expect(folders.INBOX.map((m) => m.uid)).toEqual([1, 3]);
    expect(folders["Mail/trash"]).toHaveLength(1);
    const undo = deleted.kind === "ok" ? deleted.value : null;
    expect((await mailbox.takeBack(undo!)).kind).toBe("ok");
    expect(folders.INBOX).toHaveLength(3);
    await mailbox.close();
  });
});
