import { describe, expect, it } from "vitest";
import { unsubscribeOf } from "./listHeaders";
import { fakeMail, fakeMailbox as setup, ok, type FakeMail } from "./testing";
import type { DraftMail, MailRef } from "./types";
import { decodeMailboxName } from "./utf7";

const uids = (mails: FakeMail[] | undefined) => (mails ?? []).map((mail) => mail.uid);
const ref = (uid: number, change: Partial<MailRef> = {}): MailRef => ({
  folder: "inbox",
  uid,
  generation: 7,
  ...change,
});
const commands = (writes: string[]) => writes.map((write) => write.trim().replace(/^a\d+ /, ""));
const box = () => ({
  INBOX: [1, 2, 3, 4, 5].map((uid) => fakeMail(uid, { flags: uid < 3 ? ["\\Seen"] : [] })),
  "Mail/sent": [] as FakeMail[],
  "Mail/drafts": [] as FakeMail[],
  "Mail/trash": [] as FakeMail[],
});

describe("folders", () => {
  it("names every folder by its role, and the student's own by path, umlauts included", async () => {
    const { mailbox } = setup({
      folders: { ...box(), "Mail/Spam": [], "Mail/Bachelor/Entw&APw-rfe": [], Ablage: [], Ordner: [] },
      attributes: { Ablage: "\\HasNoChildren \\Archive", Ordner: "\\Noselect \\HasChildren" },
    });
    expect(ok(await mailbox.folders())).toEqual([
      { folder: "inbox", path: ["INBOX"] },
      { folder: "sent", path: ["Mail", "sent"] },
      { folder: "drafts", path: ["Mail", "drafts"] },
      { folder: "trash", path: ["Mail", "trash"] },
      { folder: "junk", path: ["Mail", "Spam"] },
      { folder: "box:Mail/Bachelor/Entw&APw-rfe", path: ["Mail", "Bachelor", "Entwürfe"] },
      { folder: "archive", path: ["Ablage"] },
    ]);
    expect(["A&-B", "&ZeVnLIqe-", "&kaputt", "&AA-"].map(decodeMailboxName)).toEqual([
      "A&B",
      "日本語",
      "&kaputt",
      "&AA-",
    ]);
  });

  it("opens a mail in the student's own folder as read, and never a folder the server didn't list", async () => {
    const { mailbox, folders, writes } = setup({ folders: { ...box(), Bachelor: [fakeMail(4)] } });
    expect(ok(await mailbox.open("box:Bachelor", 4)).summary).toMatchObject({ folder: "box:Bachelor", seen: true });
    expect(folders.Bachelor?.[0]?.flags).toEqual(["\\Seen"]);
    expect(await mailbox.list("box:Fremd", { count: 5 })).toEqual({ kind: "not-found" });
    expect(await mailbox.list("junk", { count: 5 })).toEqual({ kind: "not-found" });
    expect(await mailbox.move([ref(1)], "archive")).toEqual({ kind: "not-found" });
    expect(writes().some((write) => write.includes("Fremd"))).toBe(false);
  });
});

describe("several mails at once", () => {
  it("moves them with one command and takes each back, leaving out what another device moved", async () => {
    const { mailbox, folders, writes } = setup({ folders: { ...box(), Bachelor: [fakeMail(8)] } });
    folders.INBOX?.splice(2, 1);
    const undo = ok(await mailbox.move([ref(2), ref(3), ref(4)], "box:Bachelor"));
    expect(undo).toEqual({
      from: "inbox",
      at: "box:Bachelor",
      generation: 7,
      mails: [
        { was: 2, uid: 9 },
        { was: 4, uid: 10 },
      ],
    });
    expect([uids(folders.INBOX), uids(folders.Bachelor)]).toEqual([
      [1, 5],
      [8, 9, 10],
    ]);
    expect(commands(writes()).filter((c) => c.includes("MOVE"))).toEqual(['UID MOVE 2,4 "Bachelor"']);
    expect(ok(await mailbox.takeBack(undo!))).toMatchObject({
      from: "box:Bachelor",
      at: "inbox",
      mails: [
        { was: 2, uid: 6 },
        { was: 4, uid: 7 },
      ],
    });
    expect(uids(folders.INBOX)).toEqual([1, 5, 6, 7]);
  });

  it("reads COPYUID's ranges, and expunges only the mails whose copies the server named", async () => {
    const ranges = setup({
      folders: box(),
      intercept: (line, tag) =>
        line.includes("UID MOVE") ? `* OK [COPYUID 7 2:4 30:32] moved\r\n${tag} OK done\r\n` : null,
    });
    expect(ok(await ranges.mailbox.move([ref(2), ref(3), ref(4)], "trash"))?.mails).toEqual([
      { was: 2, uid: 30 },
      { was: 3, uid: 31 },
      { was: 4, uid: 32 },
    ]);
    const copying = setup({
      folders: box(),
      loggedInCapabilities: "IMAP4rev1 UIDPLUS",
      intercept: (line, tag) => (line.includes("UID COPY") ? `${tag} OK [COPYUID 7 2 30] done\r\n` : null),
    });
    ok(await copying.mailbox.move([ref(2), ref(3)], "trash"));
    expect(uids(copying.folders.INBOX)).toEqual([1, 3, 4, 5]);
  });

  it("takes no number beyond a UID's 32 bits, which counting would never get past", async () => {
    const { mailbox } = setup({
      folders: box(),
      intercept: (line, tag) =>
        line.includes("UID MOVE") ? `* OK [COPYUID 7 2 9007199254740992] moved\r\n${tag} OK done\r\n` : null,
    });
    expect(ok(await mailbox.move([ref(2)], "trash"))).toBeNull();
  });

  it("names the mails that moved when the server stopped half-way, and calls a plain refusal one", async () => {
    const half = (code: string) =>
      setup({
        folders: box(),
        intercept: (line, tag) => (line.includes("UID MOVE") ? `${code}${tag} NO [LIMIT] stopped\r\n` : null),
      });
    const some = half("* OK [COPYUID 7 2 30] moved\r\n* 2 EXPUNGE\r\n");
    expect(ok(await some.mailbox.move([ref(2), ref(3)], "trash"))?.mails).toEqual([{ was: 2, uid: 30 }]);
    expect((await half("").mailbox.move([ref(2), ref(3)], "trash")).kind).toBe("unknown");
  });

  it("marks them together, and all unread ones of a folder", async () => {
    const { mailbox, folders, writes } = setup({ folders: box() });
    ok(await mailbox.mark([ref(1), ref(2)], "flagged", true));
    expect(folders.INBOX?.map((mail) => mail.flags.includes("\\Flagged"))).toEqual([true, true, false, false, false]);
    expect(ok(await mailbox.markAllSeen("inbox")).map((mail) => mail.uid)).toEqual([3, 4, 5]);
    expect(folders.INBOX?.every((mail) => mail.flags.includes("\\Seen"))).toBe(true);
    expect(commands(writes()).filter((c) => c.startsWith("UID STORE"))).toEqual([
      "UID STORE 1:2 +FLAGS.SILENT (\\Flagged)",
      "UID STORE 3:5 +FLAGS.SILENT (\\Seen)",
    ]);
    expect(ok(await mailbox.markAllSeen("inbox"))).toEqual([]);
  });
});

describe("drafts", () => {
  const draft = (change: Partial<DraftMail> = {}): DraftMail => ({
    from: null,
    to: [],
    cc: [],
    bcc: [{ name: null, address: "geheim@example.net" }],
    subject: "Frage",
    text: "Hallo",
    inReplyTo: "<m1@example.org>",
    references: ["<m1@example.org>"],
    attachments: [],
    ...change,
  });

  it("stores an unfinished mail with its Bcc, then moves the version it replaces to the trash", async () => {
    const { mailbox, folders, writes } = setup({ folders: box() });
    const first = ok(await mailbox.saveDraft(draft(), null));
    expect(first).toEqual({ folder: "drafts", generation: 7, uid: 1 });
    const stored = folders["Mail/drafts"]?.[0];
    expect(stored?.flags).toEqual(["\\Draft", "\\Seen"]);
    expect(stored?.parts[""]).toMatch(/\r\nBcc: geheim@example\.net\r\nSubject: Frage\r\n/);
    expect(stored?.parts[""]).not.toMatch(/^From:/m);
    ok(await mailbox.saveDraft(draft({ text: "Hallo Erika" }), first));
    expect([uids(folders["Mail/drafts"]), uids(folders["Mail/trash"])]).toEqual([[2], [1]]);
    const order = commands(writes()).filter((c) => /^APPEND|MOVE/.test(c));
    expect(order.at(-1)).toBe('UID MOVE 1 "Mail/trash"');
  });

  it("keeps the old version when the new one wasn't stored, and calls a stored one stored whatever comes after", async () => {
    const full = setup({
      folders: { ...box(), "Mail/drafts": [fakeMail(1)] },
      intercept: (line, tag) => (line.includes("APPEND") ? `${tag} NO [OVERQUOTA] full\r\n` : null),
    });
    const old = ref(1, { folder: "drafts" });
    expect(await full.mailbox.saveDraft(draft(), old)).toEqual({ kind: "unknown", signature: "APPEND NO" });
    expect(uids(full.folders["Mail/drafts"])).toEqual([1]);
    const lost = setup({
      folders: { ...box(), "Mail/drafts": [fakeMail(1)] },
      intercept: (line) => (line.includes("UID MOVE") ? { reply: "", close: true } : null),
    });
    expect(ok(await lost.mailbox.saveDraft(draft(), old))).toMatchObject({ uid: 2 });
    // The connection ends before the answer to the stored mail: nobody knows, and saying "not saved" would make a second one.
    const unsure = setup({
      folders: box(),
      intercept: (line) => (line.includes("APPEND") ? { reply: "", close: true } : null),
    });
    expect(await unsure.mailbox.saveDraft(draft(), null)).toEqual({ kind: "interrupted" });
  });

  it("marks the answered mail by its id when the reply was a draft", async () => {
    const { mailbox, folders } = setup({ folders: box() });
    ok(await mailbox.markAnswered("<m2@example.org>"));
    ok(await mailbox.markAnswered("<weg@example.org>"));
    expect(folders.INBOX?.map((mail) => mail.flags.includes("\\Answered"))).toEqual([false, true, false, false, false]);
  });
});

describe("what a mail carries besides its text", () => {
  it("reads the way out of a mailing list, an https page first", async () => {
    const header =
      "References: <r@x>\r\nList-Unsubscribe: <mailto:weg@list.example.org?subject=weg>,\r\n <https://list.example.org/weg>\r\n\r\n";
    const { mailbox } = setup({ folders: { INBOX: [fakeMail(1, { parts: { "1": "Text", HEADER: header } })] } });
    expect(ok(await mailbox.open("inbox", 1))).toMatchObject({
      references: ["<r@x>"],
      unsubscribe: "https://list.example.org/weg",
    });
    expect(unsubscribeOf("<mailto:weg@example.org>")).toBe("mailto:weg@example.org");
    expect(unsubscribeOf("<javascript:alert(1)>, <http://unsicher.example.org>")).toBeNull();
  });

  it("tells a picture of the text from a file sent along, and prefers HTML to an empty plain part", async () => {
    const html = '("text" "html" ("charset" "utf-8") NIL NIL "7bit" 40 1 NIL NIL NIL NIL)';
    const empty = '("text" "plain" ("charset" "utf-8") NIL NIL "7bit" 2 1 NIL NIL NIL NIL)';
    const logo = '("image" "png" ("name" "logo.png") "<logo@x>" NIL "base64" 900 NIL ("inline" NIL) NIL NIL)';
    const photo = '("image" "png" ("name" "foto.png") "<foto@x>" NIL "base64" 900 NIL ("attachment" NIL) NIL NIL)';
    // Apple Mail sends photos inline, without a name for the HTML to call them by.
    const inline = photo.replace('"<foto@x>"', "NIL").replace('"attachment"', '"inline"');
    const mail = (uid: number, second: string) =>
      fakeMail(uid, {
        bodystructure: `((${empty}${html} "alternative" NIL NIL NIL NIL)${second} "mixed" NIL NIL NIL NIL)`,
        parts: { "1.2": "<p>Nur hier steht es</p>" },
      });
    const { mailbox } = setup({ folders: { INBOX: [mail(1, logo), mail(2, photo), mail(3, inline)] } });
    const { mails } = ok(await mailbox.list("inbox", { count: 5 }));
    expect(mails.map((entry) => entry.hasAttachments)).toEqual([true, true, false]);
    const opened = ok(await mailbox.open("inbox", 1));
    expect([opened.source, opened.text]).toEqual(["html", "Nur hier steht es"]);
    expect(opened.attachments).toMatchObject([{ fileName: "logo.png", inline: true }]);
  });

  it("keeps a short plain answer beside an empty HTML one", async () => {
    const part = (kind: string, size: number) =>
      `("text" "${kind}" ("charset" "utf-8") NIL NIL "7bit" ${size} 1 NIL NIL NIL NIL)`;
    const mail = fakeMail(1, {
      bodystructure: `(${part("plain", 2)}${part("html", 0)} "alternative" NIL NIL NIL NIL)`,
      parts: { "1": "OK", "2": "" },
    });
    const { mailbox } = setup({ folders: { INBOX: [mail] } });
    expect(ok(await mailbox.open("inbox", 1)).text).toBe("OK");
  });
});
