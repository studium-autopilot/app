import { describe, expect, it } from "vitest";
import { fakeMail, fakeMailbox as setup, ok, type FakeMail } from "./testing";
import type { MailRef } from "./types";

const uids = (mails: FakeMail[] | undefined) => (mails ?? []).map((mail) => mail.uid);
const withTrash = (inbox = [fakeMail(3), fakeMail(5), fakeMail(9)]) => ({
  INBOX: inbox,
  "Mail/sent": [fakeMail(2)],
  "Mail/drafts": [],
  "Mail/trash": [fakeMail(40)],
});
const ref = (uid: number, change: Partial<MailRef> = {}): MailRef => ({
  folder: "inbox",
  uid,
  generation: 7,
  ...change,
});
/** Every IMAP command the mailbox wrote, without tags. */
const commands = (writes: string[]) => writes.map((write) => write.trim().replace(/^a\d+ /, ""));

describe("deleting a mail", () => {
  it("moves exactly the shown mail to the trash and takes it back under its new number", async () => {
    const { mailbox, folders, writes } = setup({ folders: withTrash(), generations: { "Mail/trash": 11 } });
    const [shown] = ok(await mailbox.list("inbox", { count: 5 })).mails.filter((mail) => mail.uid === 5);
    const undo = ok(await mailbox.move([shown!], "trash"));
    expect(undo).toEqual({ from: "inbox", at: "trash", generation: 11, mails: [{ was: 5, uid: 41 }] });
    expect(uids(folders.INBOX)).toEqual([3, 9]);
    expect(uids(folders["Mail/trash"])).toEqual([40, 41]);
    // The list counts right although no EXISTS came for the mail that left.
    expect(ok(await mailbox.list("inbox", { count: 5 })).total).toBe(2);

    expect(ok(await mailbox.takeBack(undo!))).toEqual({
      from: "trash",
      at: "inbox",
      generation: 7,
      mails: [{ was: 5, uid: 10 }],
    });
    expect(uids(folders.INBOX)).toEqual([3, 9, 10]);
    expect(uids(folders["Mail/trash"])).toEqual([40]);
    expect(commands(writes()).filter((c) => /EXPUNGE|Deleted|CREATE|DELETE/.test(c))).toEqual([]);
  });

  it("touches nothing when the folder was made anew or another device took the mail first", async () => {
    const { mailbox, folders, writes } = setup({ folders: withTrash() });
    expect(await mailbox.move([ref(5, { generation: 6 })], "trash")).toEqual({ kind: "not-found" });
    expect(await mailbox.move([ref(4)], "trash")).toEqual({ kind: "not-found" });
    expect(await mailbox.mark([ref(5, { generation: 6 })], "seen", true)).toEqual({ kind: "not-found" });
    expect(await mailbox.takeBack({ from: "inbox", at: "trash", generation: 6, mails: [{ was: 5, uid: 40 }] })).toEqual(
      { kind: "not-found" },
    );
    expect(uids(folders.INBOX)).toEqual([3, 5, 9]);
    expect(uids(folders["Mail/trash"])).toEqual([40]);
    expect(commands(writes()).filter((c) => /MOVE|COPY|STORE/.test(c))).toEqual([]);
  });

  it("without MOVE copies first and expunges that one mail only", async () => {
    const other = fakeMail(3, { flags: ["\\Deleted"] });
    const { mailbox, folders, writes } = setup({
      folders: withTrash([other, fakeMail(5)]),
      loggedInCapabilities: "IMAP4rev1 UIDPLUS",
    });
    expect(ok(await mailbox.move([ref(5)], "trash"))).toEqual({
      from: "inbox",
      at: "trash",
      generation: 7,
      mails: [{ was: 5, uid: 41 }],
    });
    expect(uids(folders.INBOX)).toEqual([3]);
    expect(folders["Mail/trash"]?.at(-1)?.flags).toEqual([]);
    expect(commands(writes()).slice(-3)).toEqual([
      'UID COPY 5 "Mail/trash"',
      "UID STORE 5 +FLAGS.SILENT (\\Deleted)",
      "UID EXPUNGE 5",
    ]);

    const failing = setup({
      folders: withTrash(),
      loggedInCapabilities: "IMAP4rev1 UIDPLUS",
      intercept: (line, tag) => (line.includes("UID COPY") ? `${tag} NO [OVERQUOTA] full\r\n` : null),
    });
    expect(await failing.mailbox.move([ref(5)], "trash")).toEqual({
      kind: "unknown",
      signature: "UID COPY NO OVERQUOTA",
    });
    expect(failing.folders.INBOX?.find((mail) => mail.uid === 5)?.flags).toEqual([]);
  });

  it("deletes nothing where the server names no trash or can't move a mail safely", async () => {
    const { "Mail/trash": _trash, ...noTrash } = withTrash();
    for (const options of [{ folders: noTrash }, { folders: withTrash(), loggedInCapabilities: "IMAP4rev1" }]) {
      const { mailbox, folders } = setup(options);
      expect(await mailbox.move([ref(5)], "trash")).toEqual({ kind: "no-trash" });
      expect(uids(folders.INBOX)).toEqual([3, 5, 9]);
    }
  });

  it("asks for the capabilities a login's answer left out, and takes the trash the server marks", async () => {
    const folders = { INBOX: [fakeMail(5)], Papierkorb: [], "Mail/trash": [] };
    const { mailbox, writes } = setup({
      folders,
      attributes: { Papierkorb: "\\HasNoChildren \\Trash" },
      tellCapabilities: false,
    });
    ok(await mailbox.move([ref(5)], "trash"));
    expect(uids(folders.Papierkorb)).toEqual([1]);
    expect(commands(writes())).toContain("CAPABILITY");
  });

  it("says when the connection ended in the middle, apart from an outage before anything was changed", async () => {
    const lost = setup({
      folders: withTrash(),
      intercept: (line) => (line.includes("UID MOVE") ? { reply: "* BYE\r\n", close: true } : null),
    });
    expect(await lost.mailbox.move([ref(5)], "trash")).toEqual({ kind: "interrupted" });
    const before = setup({
      folders: withTrash(),
      intercept: (line) => (line.includes("UID FETCH") ? { reply: "", close: true } : null),
    });
    expect(await before.mailbox.move([ref(5)], "trash")).toEqual({ kind: "unavailable", error: null });
    const offline = setup({ folders: withTrash() });
    offline.sockets.failNextOpen("imap");
    expect(await offline.mailbox.move([ref(5)], "trash")).toEqual({ kind: "unavailable", error: "network" });
  });
});

describe("marking a mail", () => {
  it("makes an opened mail unread again and sets and clears its flag, in read-only folders too", async () => {
    const { mailbox, folders } = setup({ folders: withTrash() });
    const opened = ok(await mailbox.open("inbox", 5)).summary;
    ok(await mailbox.mark([opened], "seen", false));
    expect(ok(await mailbox.list("inbox", { count: 5 })).mails.find((mail) => mail.uid === 5)?.seen).toBe(false);
    ok(await mailbox.mark([opened], "flagged", true));
    expect(folders.INBOX?.[1]?.flags).toEqual(["\\Flagged"]);
    ok(await mailbox.mark([opened], "flagged", false));
    expect(folders.INBOX?.[1]?.flags).toEqual([]);
    const sent = ok(await mailbox.list("sent", { count: 5 })).mails[0]!;
    ok(await mailbox.mark([sent], "flagged", true));
    expect(folders["Mail/sent"]?.[0]?.flags).toEqual(["\\Flagged"]);
  });
});
