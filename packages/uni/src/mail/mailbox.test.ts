import { describe, expect, it } from "vitest";
import { INITIAL_LOGIN_STATE, UNCLEAR_PAUSE_MS } from "../login/policy";
import { base64Encode, bytesToByteString, utf8Encode } from "./bytes";
import { fakeImapServer } from "./fakeServers";
import { createImapMailbox } from "./mailbox";
import { fakeMail, fakeMailbox as setup, memoryStore, ok, PASSWORD, scriptedMailSockets, START, TEXT_STRUCTURE, USER } from "./testing";

const WITH_PDF = `(${TEXT_STRUCTURE}("application" "pdf" ("name" "blatt.pdf") NIL NIL "base64" 1400 NIL ("attachment" ("filename" "blatt.pdf")) NIL NIL) "mixed" ("boundary" "b") NIL NIL NIL)`;

describe("login", () => {
  it("sends the password once, in AUTHENTICATE PLAIN with SASL-IR, never in LOGIN", async () => {
    const { mailbox, writes } = setup();
    ok(await mailbox.list("inbox", { count: 2 }));
    ok(await mailbox.list("inbox", { count: 2 }));
    const secret = base64Encode(utf8Encode(`\u0000${USER}\u0000${PASSWORD}`));
    const all = writes();
    expect(all.filter((write) => write.includes(secret))).toEqual([`a1 AUTHENTICATE PLAIN ${secret}\r\n`]);
    expect(all.some((write) => write.includes(PASSWORD) || /^\S+ LOGIN /i.test(write))).toBe(false);
  });

  it("locks every service on a rejection, and the mailbox doesn't try again", async () => {
    const { mailbox, sockets, store, time } = setup({ password: "falsch" });
    const failed = { kind: "login-failed", attempt: { kind: "done", outcome: { kind: "rejected" } } };
    expect(await mailbox.list("inbox", { count: 5 })).toEqual(failed);
    expect(store.value.rejectedAt).toBe(time.now);
    time.now += 60_000;
    expect(await mailbox.open("inbox", 3)).toEqual(failed);
    expect(sockets.opened("imap")).toBe(1);
    const again = setup({ store, trigger: "user" });
    expect(await again.mailbox.list("inbox", { count: 5 })).toEqual({ kind: "login-failed", attempt: { kind: "refused", reason: "rejected" } });
    expect(again.sockets.opened("imap")).toBe(0);
  });

  it("pauses background logins for 24 h after an unclear answer; a tap may still try", async () => {
    const intercept = (line: string, tag: string) => (line.includes("AUTHENTICATE") ? `${tag} NO [ALERT] Service temporarily limited\r\n` : null);
    const { mailbox, store, time } = setup({ intercept });
    const result = await mailbox.list("inbox", { count: 5 });
    expect(result).toMatchObject({ kind: "login-failed", attempt: { kind: "done", outcome: { kind: "unclear", passwordSent: true, step: "password" } } });
    expect(JSON.stringify(result)).not.toContain("limited");
    expect(store.value.services.mail.pausedUntil).toBe(time.now + UNCLEAR_PAUSE_MS);
    const background = setup({ store });
    expect(await background.mailbox.list("inbox", { count: 5 })).toEqual({ kind: "login-failed", attempt: { kind: "refused", reason: "paused" } });
    const tap = setup({ store, trigger: "user" });
    ok(await tap.mailbox.list("inbox", { count: 5 }));
    expect(tap.store.value.services.mail.pausedUntil).toBeNull();
  });

  it("reads \"authentication failure\" without a code as a rejection", async () => {
    const intercept = (line: string, tag: string) => (line.includes("AUTHENTICATE") ? `${tag} NO [AUTHENTICATIONFAILED] Invalid\r\n` : null);
    expect(await setup({ intercept }).mailbox.list("inbox", { count: 1 })).toMatchObject({ attempt: { outcome: { kind: "rejected" } } });
  });

  it("sends nothing without a password, and doesn't connect without a username", async () => {
    const { mailbox, writes, store } = setup({ password: "" });
    expect(await mailbox.list("inbox", { count: 5 })).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: { kind: "missing-credentials" } } });
    expect(writes().some((write) => write.includes("AUTHENTICATE"))).toBe(false);
    expect(store.value).toEqual(INITIAL_LOGIN_STATE);
    const sockets = scriptedMailSockets({});
    const nobody = createImapMailbox({
      sockets, credentials: { username: " ", readPassword: async () => PASSWORD }, loginStore: memoryStore(), clock: { now: () => START },
      sleep: async () => undefined, trigger: "user", random: () => 0,
    });
    expect(await nobody.list("inbox", { count: 5 })).toMatchObject({ attempt: { outcome: { kind: "missing-credentials" } } });
  });

  it("stops before the password when the server offers no AUTH=PLAIN with SASL-IR", async () => {
    const { mailbox, writes } = setup({ capabilities: "IMAP4rev1 AUTH=LOGIN AUTH=PLAIN" });
    expect(await mailbox.list("inbox", { count: 5 })).toMatchObject({ attempt: { outcome: { kind: "unclear", passwordSent: false } } });
    expect(writes().some((write) => /AUTHENTICATE|LOGIN /.test(write))).toBe(false);
  });

  it("is unavailable when the server can't be reached, and that doesn't stick", async () => {
    const { mailbox, sockets, time } = setup();
    sockets.failNextOpen("imap");
    expect(await mailbox.list("inbox", { count: 5 })).toEqual({ kind: "unavailable", error: "network" });
    time.now += 30_000;
    ok(await mailbox.list("inbox", { count: 5 }));
  });
});

describe("reading", () => {
  it("lists newest first, page by page, on one connection", async () => {
    const { mailbox, sockets, writes } = setup();
    const first = ok(await mailbox.list("inbox", { count: 2 }));
    expect([first.total, first.unseen, first.older, first.mails.map((mail) => mail.uid)]).toEqual([5, 3, 4, [5, 4]]);
    expect(first.mails[0]).toEqual({
      uid: 5, folder: "inbox", from: { name: "Erika Musterfrau", address: "erika@example.org" }, to: [{ name: null, address: "max@example.com" }],
      subject: "Mail 5", receivedAt: Date.UTC(2026, 10, 5, 8, 0), seen: false, answered: false, flagged: false, hasAttachments: false, size: 1000,
    });
    const second = ok(await mailbox.list("inbox", { before: first.older, count: 2 }));
    expect([second.older, second.mails.map((mail) => mail.uid)]).toEqual([2, [3, 2]]);
    const last = ok(await mailbox.list("inbox", { before: second.older, count: 2 }));
    expect([last.older, last.mails.map((mail) => mail.uid)]).toEqual([null, [1]]);
    expect(ok(await mailbox.list("inbox", { before: 1, count: 2 })).mails).toEqual([]);
    expect(sockets.opened("imap")).toBe(1);
    expect(writes().filter((write) => write.includes("SELECT"))).toHaveLength(1);
  });

  it("opens a mail: blocks, text, references, and \\Seen only in the inbox", async () => {
    const { mailbox, folders, writes } = setup({ folders: { INBOX: [fakeMail(7)], "Mail/sent": [fakeMail(3, { flags: [] })], "Mail/drafts": [] } });
    const message = ok(await mailbox.open("inbox", 7));
    expect([message.source, message.text, message.summary.seen, message.references, message.messageId]).toEqual([
      "plain", "Hallo Max,\n\nGrüße", true, ["<r1@example.org>"], "<m7@example.org>",
    ]);
    expect(message.blocks).toEqual([{ kind: "paragraph", spans: [{ text: "Hallo Max," }] }, { kind: "paragraph", spans: [{ text: "Grüße" }] }]);
    expect(folders.INBOX?.[0]?.flags).toEqual(["\\Seen"]);
    const sent = ok(await mailbox.open("sent", 3));
    expect(sent.summary.seen).toBe(false);
    const all = writes();
    expect(all.filter((write) => write.includes("STORE"))).toEqual(["a5 UID STORE 7 +FLAGS.SILENT (\\Seen)\r\n"]);
    expect(all.some((write) => /EXAMINE "Mail\/sent"/.test(write))).toBe(true);
    expect(all.some((write) => /BODY\[/.test(write))).toBe(false);
    expect(await mailbox.open("inbox", 99)).toEqual({ kind: "not-found" });
  });

  it("ignores unsolicited FETCH responses (flags of other mails) in a list, an open and a download", async () => {
    const folders = { INBOX: [1, 2, 3].map((uid) => fakeMail(uid, { bodystructure: WITH_PDF, parts: { "1": "x", "2": "JVBERi0x\r\nLjQK\r\n" } })), "Mail/sent": [] };
    const shadow = fakeImapServer({ username: USER, password: PASSWORD, folders })();
    // Another client changed flags meanwhile: the server tells about mails the command didn't ask for, also about the asked one.
    const intercept = (line: string) => {
      const answer = shadow.line(line, undefined as never);
      return / FETCH /.test(line) && typeof answer === "string" ? `* 1 FETCH (UID 1 FLAGS (\\Seen))\r\n* 3 FETCH (UID 3 FLAGS (\\Flagged))\r\n${answer}` : answer;
    };
    const { mailbox } = setup({ folders, intercept });
    expect(ok(await mailbox.list("inbox", { count: 1 })).mails.map((mail) => mail.uid)).toEqual([3]);
    expect(ok(await mailbox.open("inbox", 3)).summary.uid).toBe(3);
    expect(bytesToByteString(ok(await mailbox.attachment("inbox", 3, "2")))).toBe("%PDF-1.4\n");
  });

  it("downloads an attachment decoded, and refuses one over the limit before fetching it", async () => {
    const huge = fakeMail(2, { bodystructure: WITH_PDF.replace("1400", String(50 * 1024 * 1024)) });
    const { mailbox, writes } = setup({ folders: { INBOX: [fakeMail(1, { bodystructure: WITH_PDF, parts: { "1": "x", "2": "JVBERi0x\r\nLjQK\r\n" } }), huge], "Mail/sent": [] } });
    const message = ok(await mailbox.open("inbox", 1));
    expect([message.summary.hasAttachments, message.attachments]).toEqual([true, [{ part: "2", fileName: "blatt.pdf", mimeType: "application/pdf", encodedSize: 1400 }]]);
    expect(bytesToByteString(ok(await mailbox.attachment("inbox", 1, "2")))).toBe("%PDF-1.4\n");
    expect(await mailbox.attachment("inbox", 2, "2")).toEqual({ kind: "too-large", bytes: 39_321_600 });
    expect(writes().some((write) => write.startsWith("a") && write.includes("UID FETCH 2 (BODY.PEEK[2])"))).toBe(false);
    expect(await mailbox.attachment("inbox", 1, "7")).toEqual({ kind: "not-found" });
  });

  it("reads the sender addresses from the sent folder, most used first, by SPECIAL-USE", async () => {
    const from = (local: string, name = "NIL") => `(${name} NIL "${local}" "example.org")`;
    const sent = [fakeMail(1, { from: from("alt") }), fakeMail(2, { from: from("erika", '"Erika M."') }), fakeMail(3, { from: from("erika", '"Erika Musterfrau"') }), fakeMail(4, { from: from("neu") })];
    const { mailbox } = setup({ folders: { INBOX: [], Gesendet: sent }, attributes: { Gesendet: "\\HasNoChildren \\Sent" } });
    expect(ok(await mailbox.senderAddresses())).toEqual([
      { name: "Erika Musterfrau", address: "erika@example.org" }, { name: null, address: "neu@example.org" }, { name: null, address: "alt@example.org" },
    ]);
  });

  it("says not-found for a folder the server doesn't have", async () => {
    const { mailbox } = setup({ folders: { INBOX: [] } });
    expect(await mailbox.list("drafts", { count: 5 })).toEqual({ kind: "not-found" });
    expect(ok(await mailbox.senderAddresses())).toEqual([]);
  });
});

describe("failures", () => {
  it("is unavailable after a BYE, then connects again, but not sooner than 30 s after the last connection", async () => {
    let bye = true;
    const intercept = (line: string) => (bye && line.includes("UID SEARCH ALL") ? ((bye = false), { reply: "* BYE Server shutting down\r\n", close: true }) : null);
    const { mailbox, sockets, time } = setup({ intercept });
    expect(await mailbox.list("inbox", { count: 2 })).toEqual({ kind: "unavailable", error: null });
    expect(await mailbox.list("inbox", { count: 2 })).toEqual({ kind: "unavailable", error: null });
    expect(sockets.opened("imap")).toBe(1);
    time.now += 30_000;
    expect(ok(await mailbox.list("inbox", { count: 2 })).mails).toHaveLength(2);
    expect(sockets.opened("imap")).toBe(2);
  });

  it("reads an answer it doesn't know as unknown, never as an empty list", async () => {
    const intercept = (line: string, tag: string) => (line.includes("UID SEARCH ALL") ? `${tag} OK nothing to say\r\n` : null);
    expect(await setup({ intercept }).mailbox.list("inbox", { count: 2 })).toEqual({ kind: "unknown", signature: "UID SEARCH without SEARCH" });
    const bad = (line: string, tag: string) => (line.includes("UID FETCH") ? `${tag} BAD [CLIENTBUG] Invalid\r\n` : null);
    expect(await setup({ intercept: bad }).mailbox.list("inbox", { count: 2 })).toEqual({ kind: "unknown", signature: "UID FETCH BAD CLIENTBUG" });
    const garbage = (line: string) => (line.includes("UID FETCH") ? "* 1 FETCH (UID 5 BODYSTRUCTURE (\"text\"))\r\nnonsense\r\n" : null);
    expect(await setup({ intercept: garbage }).mailbox.list("inbox", { count: 2 })).toMatchObject({ kind: "unknown" });
  });

  it("checks an idle connection with NOOP and replaces a dead one", async () => {
    let dead = false;
    const intercept = (line: string) => (dead && line.includes("NOOP") ? { reply: "", close: true } : null);
    const { mailbox, sockets, time, writes } = setup({ intercept });
    ok(await mailbox.list("inbox", { count: 1 }));
    time.now += 120_000;
    ok(await mailbox.list("inbox", { count: 1 }));
    expect([sockets.opened("imap"), writes().filter((write) => write.includes("NOOP")).length]).toEqual([1, 1]);
    time.now += 120_000;
    dead = true;
    ok(await mailbox.list("inbox", { count: 1 }));
    expect(sockets.opened("imap")).toBe(2);
  });

  it("runs concurrent calls one after the other and logs out on close", async () => {
    const { mailbox, sockets, writes } = setup();
    const [a, b] = await Promise.all([mailbox.list("inbox", { count: 1 }), mailbox.open("inbox", 5)]);
    expect([a.kind, b.kind, sockets.opened("imap")]).toEqual(["ok", "ok", 1]);
    await mailbox.close();
    expect(writes().at(-1)).toMatch(/^a\d+ LOGOUT\r\n$/);
    expect(sockets.connections[0]?.closed).toBe(true);
  });
});
