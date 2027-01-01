import type { Mailbox, MailFailure, MailMessage, MailSummary } from "@studium-autopilot/uni";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeMail, fakeMailbox as serverMailbox, ok } from "../../../../../packages/uni/src/mail/testing";
import { neighbours, outdated } from "./mailLists";
import { followMailbox, knownMail, loadFolder, openedMail, openMail, rememberOpened } from "./mailSession";
import { folderView, mailKey, mailStore } from "./mailStore";

afterEach(() => followMailbox(null));

const AT = { folder: "inbox", uid: 7 } as const;
const summary = (uid: number): MailSummary =>
  ({ uid, folder: "inbox", generation: 1, subject: `Betreff ${uid}`, seen: false }) as unknown as MailSummary;
const message = (uid: number): MailMessage => ({ summary: summary(uid) }) as unknown as MailMessage;

/** A mailbox whose list answers with the given mails, or throws. */
function fakeMailbox(answer: "ok" | "throws"): Mailbox {
  return {
    close: () => Promise.resolve(),
    folders: async () => ({ kind: "ok", value: [] }),
    previews: async () => ({ kind: "ok", value: new Map() }),
    list: () =>
      answer === "throws"
        ? Promise.reject(new Error("connection reset"))
        : Promise.resolve({ kind: "ok", value: { mails: [summary(7)], total: 1, unseen: 1, older: null } }),
  } as unknown as Mailbox;
}

describe("the Postfach's session", () => {
  it("shows one login's mails to that login only, and drops them at sign-out", async () => {
    const first = fakeMailbox("ok");
    expect(await loadFolder(first, "inbox", "first", 0)).toBe("done");
    rememberOpened(first, message(7));
    expect(knownMail(first, AT)?.uid).toBe(7);
    expect(openedMail(first, "inbox", 7)).not.toBeNull();

    const second = fakeMailbox("ok");
    expect(knownMail(second, AT)).toBeNull();
    expect(openedMail(second, "inbox", 7)).toBeNull();
    expect(knownMail(null, AT)).toBeNull();

    followMailbox(null);
    expect(knownMail(first, AT)).toBeNull();
    expect(openedMail(first, "inbox", 7)).toBeNull();
    expect([mailStore().previews.size, mailStore().folders]).toEqual([0, null]);
  });

  it("stops loading when the list throws, so a pull can try again", async () => {
    const mailbox = fakeMailbox("throws");
    expect(await loadFolder(mailbox, "sent", "first", 0)).toBe("failed");
    // Loading again runs a new load instead of joining one that never ends.
    expect(await loadFolder(mailbox, "sent", "refresh", 1)).toBe("failed");
  });
});

/** An inbox of 60 mails; the newest 50 are one page. */
async function inbox() {
  const mails = Array.from({ length: 60 }, (_, i) => fakeMail(i + 1, { date: "09-Nov-2026 09:00:00 +0100" }));
  const fake = serverMailbox({ folders: { INBOX: mails, "Mail/sent": [], "Mail/drafts": [] } });
  await loadFolder(fake.mailbox, "inbox", "first", 0);
  return { ...fake, inbox: fake.folders.INBOX! };
}
const uids = () => folderView("inbox").mails.map((mail) => mail.uid);

describe("opening a mail", () => {
  it("tells the lists that another device flagged it", async () => {
    const { mailbox, inbox: mails } = await inbox();
    expect(knownMail(mailbox, { folder: "inbox", uid: 60 })?.flagged).toBe(false);
    mails.at(-1)!.flags.push("\\Flagged");
    await openMail(mailbox, "inbox", 60);
    expect(knownMail(mailbox, { folder: "inbox", uid: 60 })).toMatchObject({ seen: true, flagged: true });
  });
});

describe("looking for new mail while the list is open", () => {
  it("puts new mails on top, drops moved ones and keeps the older ones loaded before", async () => {
    const { mailbox, inbox: mails } = await inbox();
    await loadFolder(mailbox, "inbox", "more", 0);
    expect(uids()).toHaveLength(60);
    mails.push(fakeMail(61, { date: "10-Nov-2026 09:00:00 +0100" }));
    // Another device moved mail 40.
    mails.splice(39, 1);
    expect(await loadFolder(mailbox, "inbox", "quiet", 1)).toBe("done");
    expect([uids()[0], uids().includes(40), uids().at(-1), uids().length]).toEqual([61, false, 1, 60]);
    expect(folderView("inbox").older).toBeNull();
  });

  it("puts right a list whose last change nobody confirmed", async () => {
    const { mailbox, inbox: mails } = await inbox();
    outdated("inbox");
    mails.pop();
    expect(await loadFolder(mailbox, "inbox", "quiet", 1)).toBe("done");
    expect([uids()[0], folderView("inbox").loadedAt]).toEqual([59, 1]);
  });

  it("leaves no gap when more came than one page holds", async () => {
    const { mailbox, inbox: mails } = await inbox();
    for (let uid = 61; uid <= 111; uid++) mails.push(fakeMail(uid, { date: "10-Nov-2026 09:00:00 +0100" }));
    await loadFolder(mailbox, "inbox", "quiet", 1);
    expect([uids()[0], uids().at(-1), uids().length]).toEqual([111, 62, 50]);
    await loadFolder(mailbox, "inbox", "more", 1);
    expect(uids()).toContain(61);
  });

  it("drops a moved mail from below the newest page once the list is doubtful", async () => {
    const { mailbox, inbox: mails } = await inbox();
    await loadFolder(mailbox, "inbox", "more", 0);
    outdated("inbox");
    mails.shift();
    await loadFolder(mailbox, "inbox", "quiet", 1);
    expect([uids().length, uids().at(-1)]).toEqual([59, 2]);
    expect(folderView("inbox")).toMatchObject({ older: null, loadedAt: 1 });
  });

  it("shows neither a wait nor a failure", async () => {
    const { mailbox } = await inbox();
    const offline: Mailbox = { ...mailbox, list: async () => ({ kind: "unavailable", error: "network" }) };
    followMailbox(null);
    await loadFolder(mailbox, "inbox", "first", 0);
    // The same mailbox as far as the lists are concerned: only its answer changed.
    const list = vi.spyOn(mailbox, "list").mockImplementation(offline.list);
    const looking = loadFolder(mailbox, "inbox", "quiet", 1);
    expect(folderView("inbox").loading).toBeNull();
    expect(await looking).toBe("failed");
    expect([folderView("inbox").failure, uids().length]).toEqual([null, 50]);
    list.mockRestore();
  });
});

describe("what comes with the list", () => {
  it("reads the first words after the list and marks nothing as read by it", async () => {
    const { mailbox, inbox: mails } = await inbox();
    const newest = folderView("inbox").mails[0]!;
    await expect.poll(() => mailStore().previews.get(mailKey(newest))).toBe("Hallo Max, Grüße");
    await expect.poll(() => mailStore().previews.size).toBe(50);
    expect(mails.some((mail) => mail.flags.includes("\\Seen"))).toBe(false);
    await expect.poll(() => mailStore().folders?.map((info) => info.folder)).toContain("sent");
    expect(knownMail(mailbox, newest)?.seen).toBe(false);
  });

  it("finds a folder made elsewhere with the next pull", async () => {
    const { mailbox, folders } = await inbox();
    await expect.poll(() => mailStore().folders?.length).toBe(3);
    folders["Mail/Praktikum"] = [];
    await loadFolder(mailbox, "inbox", "refresh", 1);
    await expect.poll(() => mailStore().folders?.map((info) => info.folder)).toContain("box:Mail/Praktikum");
  });

  it("asks for the next login's folders while the last one's are still on their way", async () => {
    let answer = () => {};
    const slow = {
      ...fakeMailbox("ok"),
      folders: () => new Promise((done) => (answer = () => done({ kind: "ok", value: [] }))),
    };
    await loadFolder(slow as unknown as Mailbox, "inbox", "first", 0);
    const next: Mailbox = {
      ...fakeMailbox("ok"),
      folders: async () => ({ kind: "ok", value: [{ folder: "inbox", path: ["INBOX"] }] }),
    };
    await loadFolder(next, "inbox", "first", 0);
    await expect.poll(() => mailStore().folders?.length).toBe(1);
    answer();
  });

  it("tries the login again when the student asks for the mail once more, and not while it pauses", async () => {
    let limited = true;
    const { mailbox, time, writes } = serverMailbox({
      intercept: (line, tag) =>
        limited && line.includes("AUTHENTICATE") ? `${tag} NO [ALERT] Service temporarily limited\r\n` : null,
    });
    const logins = () => writes().filter((write) => write.includes("AUTHENTICATE")).length;
    const failed = await openMail(mailbox, "inbox", 5);
    expect([failed.kind, logins()]).toEqual(["login-failed", 1]);
    limited = false;
    time.now += 60_000;
    const pausing = await openMail(mailbox, "inbox", 5, failed as MailFailure);
    expect([pausing.kind, logins()]).toEqual(["login-failed", 1]);
    time.now += 25 * 60 * 60_000;
    expect((await openMail(mailbox, "inbox", 5)).kind).toBe("login-failed");
    ok(await openMail(mailbox, "inbox", 5, pausing as MailFailure));
    expect(logins()).toBe(2);
  });

  it("knows the mails before and after the open one", async () => {
    const { mailbox } = await inbox();
    ok(await openMail(mailbox, "inbox", 60));
    expect(neighbours({ folder: "inbox", uid: 60 }, null)).toMatchObject({ newer: null, older: { uid: 59 } });
    expect(neighbours({ folder: "inbox", uid: 30 }, "unread")).toMatchObject({
      newer: { uid: 31 },
      older: { uid: 29 },
    });
    expect(neighbours({ folder: "sent", uid: 1 }, null)).toEqual({ newer: null, older: null });
  });
});
