import type { Mailbox } from "@studium-autopilot/uni";
import { afterEach, describe, expect, it } from "vitest";
import { fakeMail, fakeMailbox, ok, type FakeMailboxOptions } from "../../../../../packages/uni/src/mail/testing";
import { deleteMail, markMail, restoreMail } from "./mailChanges";
import { folderView, followMailbox, knownMail, loadFolder, markSeen, openMail } from "./mailSession";

afterEach(() => followMailbox(null));

const dated = (uid: number, seen: boolean) =>
  fakeMail(uid, { flags: seen ? ["\\Seen"] : [], date: `0${uid}-Nov-2026 09:00:00 +0100` });

/** The inbox with mails 1 to 4, 3 and 4 unread, as the Postfach shows it. */
async function shown(options: FakeMailboxOptions = {}) {
  const folders = { INBOX: [1, 2, 3, 4].map((uid) => dated(uid, uid < 3)), "Mail/trash": [fakeMail(9)] };
  const fake = fakeMailbox({ folders, ...options });
  await loadFolder(fake.mailbox, "inbox", "first", 0);
  return { ...fake, mail: (uid: number) => knownMail(fake.mailbox, "inbox", uid)! };
}
const list = () => {
  const { mails, total, unseen } = folderView("inbox");
  return { days: mails.map((mail) => new Date(mail.receivedAt).getUTCDate()), total, unseen };
};
const ALL = { days: [4, 3, 2, 1], total: 4, unseen: 2 };

describe("deleting in the lists", () => {
  it("takes the mail out at once and puts it back where it stood, under its new number", async () => {
    const { mailbox, mail, folders } = await shown();
    const deleting = deleteMail(mailbox, mail(3));
    expect(list()).toEqual({ days: [4, 2, 1], total: 3, unseen: 1 });
    const deleted = ok(await deleting);
    expect(list()).toEqual({ days: [4, 2, 1], total: 3, unseen: 1 });
    ok(await restoreMail(mailbox, deleted!));
    expect(list()).toEqual(ALL);
    // The number it has now is the one the next change goes to.
    ok(await deleteMail(mailbox, mail(5)));
    expect(folders.INBOX?.map((m) => m.uid)).toEqual([1, 2, 4]);
  });

  it("shows the mail again when nothing was deleted, and asks the server anew when nobody knows", async () => {
    const offline = await shown();
    await offline.mailbox.close();
    offline.time.now += 60_000;
    offline.sockets.failNextOpen("imap");
    expect(await deleteMail(offline.mailbox, offline.mail(3))).toEqual({ kind: "unavailable", error: "network" });
    expect(list()).toEqual(ALL);
    expect(folderView("inbox").loadedAt).toBe(0);

    const lost = await shown({
      intercept: (line) => (line.includes("UID MOVE") ? { reply: "", close: true } : null),
    });
    expect(await deleteMail(lost.mailbox, lost.mail(3))).toEqual({ kind: "interrupted" });
    expect(list()).toEqual(ALL);
    expect(folderView("inbox").loadedAt).toBeNull();
  });

  it("drops a mail another device deleted first", async () => {
    const { mailbox, mail, folders } = await shown();
    folders.INBOX?.splice(2, 1);
    expect(await deleteMail(mailbox, mail(3))).toEqual({ kind: "not-found" });
    expect(list().days).toEqual([4, 2, 1]);
    expect(folderView("inbox").loadedAt).toBeNull();
  });

  it("changes no list of the next login when the answer comes after signing out", async () => {
    const { mailbox, mail } = await shown();
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const slow: Mailbox = { ...mailbox, remove: (ref) => answered.then(() => mailbox.remove(ref)) };
    const chosen = mail(3);
    await loadFolder(slow, "inbox", "first", 0);
    const deleting = deleteMail(slow, chosen);
    const next = await shown();
    answer();
    ok(await deleting);
    expect(knownMail(next.mailbox, "inbox", 3)).not.toBeNull();
    expect(list()).toEqual(ALL);
  });
});

describe("marking in the lists", () => {
  it("shows every mail the server marked read, also one left before it came, and keeps the student's last word", async () => {
    const { mailbox, mail, folders } = await shown();
    const opening = [openMail(mailbox, "inbox", 3), openMail(mailbox, "inbox", 4)];
    const unread = markMail(mailbox, mail(4), "seen", false);
    await Promise.all([...opening, unread]);
    expect(folders.INBOX?.map((m) => m.flags)).toEqual([["\\Seen"], ["\\Seen"], ["\\Seen"], []]);
    expect([mail(3).seen, mail(4).seen, list().unseen]).toEqual([true, false, 1]);
  });

  it("makes a read mail unread and counts it, and takes it back when the server didn't", async () => {
    const { mailbox, mail, folders } = await shown();
    markSeen({ folder: "inbox", uid: 4 });
    expect(list().unseen).toBe(1);
    ok(await markMail(mailbox, mail(4), "seen", false));
    expect([mail(4).seen, list().unseen, folders.INBOX?.[3]?.flags]).toEqual([false, 2, []]);

    const failing: Mailbox = { ...mailbox, mark: () => Promise.reject(new Error("connection reset")) };
    await loadFolder(failing, "inbox", "first", 0);
    const seen = knownMail(failing, "inbox", 1)!;
    expect((await markMail(failing, seen, "seen", false)).kind).toBe("unavailable");
    expect([knownMail(failing, "inbox", 1)?.seen, list().unseen]).toEqual([true, 2]);
  });
});
