import type { Mailbox, MailFilter } from "@studium-autopilot/uni";
import { afterEach, describe, expect, it } from "vitest";
import { fakeMail, fakeMailbox, ok, type FakeMailboxOptions } from "../../../../../packages/uni/src/mail/testing";
import { markAllSeen, markMails, moveMails, restoreMails } from "./mailChanges";
import { markSeen, narrowedAnew, replaceMail } from "./mailLists";
import { followMailbox, knownMail, loadFolder, openMail } from "./mailSession";
import { EMPTY_VIEW, folderView, mailKey, mailStore, NO_SEARCH, searchState, setSearch, setView } from "./mailStore";

afterEach(() => followMailbox(null));

const dated = (uid: number, seen: boolean) =>
  fakeMail(uid, { flags: seen ? ["\\Seen"] : [], date: `0${uid}-Nov-2026 09:00:00 +0100` });

/** The inbox with mails 1 to 4, 3 and 4 unread, as the Postfach shows it. */
async function shown(options: FakeMailboxOptions = {}) {
  const folders = { INBOX: [1, 2, 3, 4].map((uid) => dated(uid, uid < 3)), "Mail/trash": [fakeMail(9)] };
  const fake = fakeMailbox({ folders, ...options });
  await loadFolder(fake.mailbox, "inbox", "first", 0);
  return { ...fake, mail: (uid: number) => knownMail(fake.mailbox, { folder: "inbox", uid })! };
}
const list = (filter: MailFilter | null = null) => {
  const { mails, total, unseen } = folderView("inbox", filter);
  return { days: mails.map((mail) => new Date(mail.receivedAt).getUTCDate()), total, unseen };
};
const ALL = { days: [4, 3, 2, 1], total: 4, unseen: 2 };

describe("deleting in the lists", () => {
  it("takes the mail out at once and puts it back where it stood, under its new number", async () => {
    const { mailbox, mail, folders } = await shown();
    const deleting = moveMails(mailbox, [mail(3)], "trash");
    expect(list()).toEqual({ days: [4, 2, 1], total: 3, unseen: 1 });
    const deleted = ok(await deleting);
    await loadFolder(mailbox, "trash", "first", 0);
    expect(folderView("trash").mails).toHaveLength(2);
    expect(list()).toEqual({ days: [4, 2, 1], total: 3, unseen: 1 });
    ok(await restoreMails(mailbox, deleted!));
    expect(list()).toEqual(ALL);
    // The trash may be the list in view.
    expect(folderView("trash").mails).toHaveLength(1);
    // The number it has now is the one the next change goes to.
    ok(await moveMails(mailbox, [mail(5)], "trash"));
    expect(folders.INBOX?.map((m) => m.uid)).toEqual([1, 2, 4]);
  });

  it("takes several at once, and one press brings them all back with their first words", async () => {
    const { mailbox, mail } = await shown();
    await expect.poll(() => mailStore().previews.get(mailKey(mail(4)))).toContain("Hallo Max");
    const moved = ok(await moveMails(mailbox, [mail(4), mail(2), mail(1)], "trash"));
    expect(list()).toEqual({ days: [3], total: 1, unseen: 1 });
    ok(await restoreMails(mailbox, moved!));
    expect(list()).toEqual(ALL);
    const [newest] = folderView("inbox").mails;
    expect(newest?.uid).toBeGreaterThan(4);
    expect(mailStore().previews.get(mailKey(newest!))).toContain("Hallo Max");
  });

  it("shows the mail again when nothing was deleted, and asks the server anew when nobody knows", async () => {
    const offline = await shown();
    await offline.mailbox.close();
    offline.time.now += 60_000;
    offline.sockets.failNextOpen("imap");
    expect(await moveMails(offline.mailbox, [offline.mail(3)], "trash")).toEqual({
      kind: "unavailable",
      error: "network",
    });
    expect(list()).toEqual(ALL);
    expect(folderView("inbox").loadedAt).toBe(0);

    const lost = await shown({
      intercept: (line) => (line.includes("UID MOVE") ? { reply: "", close: true } : null),
    });
    expect(await moveMails(lost.mailbox, [lost.mail(3)], "trash")).toEqual({ kind: "interrupted" });
    expect(list()).toEqual(ALL);
    expect(folderView("inbox").loadedAt).toBeNull();
  });

  it("drops a mail another device deleted first", async () => {
    const { mailbox, mail, folders } = await shown();
    folders.INBOX?.splice(2, 1);
    expect(await moveMails(mailbox, [mail(3)], "trash")).toEqual({ kind: "not-found" });
    expect(list().days).toEqual([4, 2, 1]);
    expect(folderView("inbox").loadedAt).toBeNull();
  });

  it("changes no list of the next login when the answer comes after signing out", async () => {
    const { mailbox, mail } = await shown();
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const slow: Mailbox = { ...mailbox, move: (mails, to) => answered.then(() => mailbox.move(mails, to)) };
    const chosen = mail(3);
    await loadFolder(slow, "inbox", "first", 0);
    const deleting = moveMails(slow, [chosen], "trash");
    const next = await shown();
    answer();
    ok(await deleting);
    expect(knownMail(next.mailbox, { folder: "inbox", uid: 3 })).not.toBeNull();
    expect(list()).toEqual(ALL);
  });

  it("brings a mail back as it is now, read in the trash meanwhile", async () => {
    const { mailbox, mail } = await shown();
    const moved = ok(await moveMails(mailbox, [mail(3)], "trash"));
    await loadFolder(mailbox, "trash", "first", 0);
    ok(await openMail(mailbox, "trash", moved!.undo.mails[0]!.uid));
    ok(await restoreMails(mailbox, moved!));
    expect(list()).toEqual({ ...ALL, unseen: 1 });
  });

  it("counts a mail once, also when an earlier answer brought it back into one of the lists", async () => {
    const { mailbox, mail } = await shown();
    await loadFolder(mailbox, "inbox", "first", 0, "unread");
    const before = folderView("inbox");
    const slow: Mailbox = {
      ...mailbox,
      move: async (mails, to) => {
        // What a list asked for before the move answers now.
        setView("inbox", null, before);
        return mailbox.move(mails, to);
      },
    };
    await loadFolder(slow, "inbox", "first", 0);
    await loadFolder(slow, "inbox", "first", 0, "unread");
    ok(await moveMails(slow, [mail(4) ?? knownMail(slow, { folder: "inbox", uid: 4 })], "trash"));
    expect(list("unread")).toEqual({ days: [3], total: 1, unseen: 1 });
    expect(list()).toEqual({ days: [3, 2, 1], total: 3, unseen: 1 });
  });

  it("asks what is left where the server moved only some, and offers those back", async () => {
    const { mailbox, mail } = await shown({
      intercept: (line, tag) =>
        line.includes("UID MOVE")
          ? `* OK [COPYUID 7 3 30] moved\r\n* 3 EXPUNGE\r\n${tag} NO [LIMIT] stopped\r\n`
          : null,
    });
    const moved = ok(await moveMails(mailbox, [mail(3), mail(4)], "trash"));
    expect(moved?.mails.map((entry) => entry.mail.uid)).toEqual([3]);
    expect(folderView("inbox").loadedAt).toBeNull();
  });

  it("asks both folders anew when the server refused half-way without a word about which", async () => {
    const { mailbox, mail } = await shown({
      intercept: (line, tag) => (line.includes("UID MOVE") ? `${tag} NO stopped\r\n` : null),
    });
    await loadFolder(mailbox, "trash", "first", 0);
    expect((await moveMails(mailbox, [mail(3)], "trash")).kind).toBe("unknown");
    expect([list(), folderView("inbox").loadedAt, folderView("trash").loadedAt]).toEqual([ALL, null, null]);
  });

  it("puts a hit back only into the search it was found by", async () => {
    const { mailbox, mail } = await shown();
    const hits = (filter: MailFilter, ...uids: number[]) =>
      setSearch({
        ...NO_SEARCH,
        text: "erika",
        filter,
        hits: { ...EMPTY_VIEW, mails: uids.map(mail), total: uids.length },
      });
    const found = () => searchState().hits?.mails.length;
    hits("unread", 4, 3);
    const first = ok(await moveMails(mailbox, [mail(3)], "trash"));
    hits("flagged");
    ok(await restoreMails(mailbox, first!));
    expect([found(), searchState().hits?.total]).toEqual([0, 0]);
    hits("unread", 4);
    const second = ok(await moveMails(mailbox, [mail(4)], "trash"));
    expect(found()).toBe(0);
    ok(await restoreMails(mailbox, second!));
    expect([found(), searchState().hits?.total]).toEqual([1, 1]);
  });

  it("loads the folder the mails went to again the next time it opens", async () => {
    const { mailbox, mail } = await shown();
    await loadFolder(mailbox, "trash", "first", 0);
    expect(folderView("trash").loadedAt).toBe(0);
    ok(await moveMails(mailbox, [mail(3)], "trash"));
    expect(folderView("trash").loadedAt).toBeNull();
  });
});

describe("marking in the lists", () => {
  it("shows every mail the server marked read, also one left before it came, and keeps the student's last word", async () => {
    const { mailbox, mail, folders } = await shown();
    const opening = [openMail(mailbox, "inbox", 3), openMail(mailbox, "inbox", 4)];
    const unread = markMails(mailbox, [{ ...mail(4), seen: true }], "seen", false);
    await Promise.all([...opening, unread]);
    expect(folders.INBOX?.map((m) => m.flags)).toEqual([["\\Seen"], ["\\Seen"], ["\\Seen"], []]);
    expect([mail(3).seen, mail(4).seen, list().unseen]).toEqual([true, false, 1]);
  });

  it("makes a read mail unread and counts it, and takes it back when the server didn't", async () => {
    const { mailbox, mail, folders } = await shown();
    markSeen({ folder: "inbox", uid: 4 });
    expect(list().unseen).toBe(1);
    ok(await markMails(mailbox, [mail(4)], "seen", false));
    expect([mail(4).seen, list().unseen, folders.INBOX?.[3]?.flags]).toEqual([false, 2, []]);

    const failing: Mailbox = { ...mailbox, mark: () => Promise.reject(new Error("connection reset")) };
    await loadFolder(failing, "inbox", "first", 0);
    const at = { folder: "inbox", uid: 1 } as const;
    expect((await markMails(failing, [knownMail(failing, at)!], "seen", false)).kind).toBe("unavailable");
    expect([knownMail(failing, at)?.seen, list().unseen]).toEqual([true, 2]);
  });

  it("keeps a mail read in the list of unread ones until that list loads again", async () => {
    const { mailbox, folders } = await shown();
    await loadFolder(mailbox, "inbox", "first", 0, "unread");
    expect(list("unread")).toEqual({ days: [4, 3], total: 2, unseen: 2 });
    ok(await openMail(mailbox, "inbox", 4));
    expect([list("unread").days, list("unread").unseen, list().unseen]).toEqual([[4, 3], 1, 1]);
    await loadFolder(mailbox, "inbox", "refresh", 1, "unread");
    expect(list("unread").days).toEqual([3]);
    expect(folders.INBOX?.[3]?.flags).toEqual(["\\Seen"]);
  });

  it("counts what is unread, not the read one still standing there", async () => {
    const { mailbox, mail } = await shown();
    await loadFolder(mailbox, "inbox", "first", 0, "unread");
    ok(await markMails(mailbox, [mail(4)], "seen", true));
    await loadFolder(mailbox, "inbox", "quiet", 1, "unread");
    expect(list("unread")).toEqual({ days: [4, 3], total: 1, unseen: 1 });
    ok(await moveMails(mailbox, [mail(4)], "trash"));
    expect(list("unread")).toEqual({ days: [3], total: 1, unseen: 1 });
  });

  it("keeps a mail read that was opened while marking failed", async () => {
    const { mailbox, mail } = await shown();
    const failing: Mailbox = {
      ...mailbox,
      markAllSeen: async () => {
        ok(await openMail(failing, "inbox", 4));
        return { kind: "unavailable", error: "network" };
      },
      mark: async () => {
        ok(await openMail(failing, "inbox", 3));
        return { kind: "unavailable", error: "network" };
      },
    };
    await loadFolder(failing, "inbox", "first", 0);
    const at = (uid: number) => knownMail(failing, { folder: "inbox", uid }) ?? mail(uid);
    await markAllSeen(failing, "inbox", folderView("inbox").mails);
    expect([at(4).seen, at(3).seen, list().unseen]).toEqual([true, false, 1]);
    await markMails(failing, [at(3)], "seen", true);
    expect([at(3).seen, list().unseen]).toEqual([true, 0]);
  });

  it("keeps every mail read that was opened meanwhile, however many", async () => {
    const numbers = [1, 2, 3, 4, 5, 6, 7];
    const { mailbox } = await shown({ folders: { INBOX: numbers.map((uid) => dated(uid, false)) } });
    const failing: Mailbox = {
      ...mailbox,
      markAllSeen: async () => {
        for (const uid of numbers.slice(0, 6)) ok(await openMail(failing, "inbox", uid));
        return { kind: "unavailable", error: "network" };
      },
    };
    await loadFolder(failing, "inbox", "first", 0);
    await markAllSeen(failing, "inbox", folderView("inbox").mails);
    const unread = folderView("inbox").mails.filter((entry) => !entry.seen);
    expect([unread.map((entry) => entry.uid), list().unseen]).toEqual([[7], 1]);
  });

  it("drops it when the student chooses the unread ones again, and asks for new ones at once", async () => {
    const { mailbox, folders } = await shown();
    await loadFolder(mailbox, "inbox", "first", 0, "unread");
    markSeen({ folder: "inbox", uid: 4 });
    folders.INBOX?.push(dated(5, false));
    narrowedAnew("inbox", "unread");
    expect(list("unread")).toMatchObject({ days: [3], total: 1 });
    await loadFolder(mailbox, "inbox", "first", 1, "unread");
    expect(list("unread").days).toContain(5);
  });

  it("marks the whole folder as read, also what no list has loaded or brings back meanwhile", async () => {
    const { mailbox, folders, mail } = await shown();
    await loadFolder(mailbox, "inbox", "first", 0, "unread");
    const marking = markAllSeen(mailbox, "inbox", folderView("inbox").mails);
    replaceMail(mail(4), { ...mail(4), seen: false });
    ok(await marking);
    expect([list().unseen, mail(4).seen]).toEqual([0, true]);
    expect(folders.INBOX?.every((m) => m.flags.includes("\\Seen"))).toBe(true);
    expect(list("unread")).toEqual({ days: [], total: 0, unseen: 0 });

    const other = await shown();
    const failing: Mailbox = { ...other.mailbox, markAllSeen: async () => ({ kind: "unavailable", error: "network" }) };
    await loadFolder(failing, "inbox", "first", 0);
    expect((await markAllSeen(failing, "inbox", folderView("inbox").mails)).kind).toBe("unavailable");
    expect(list()).toEqual(ALL);
  });
});
