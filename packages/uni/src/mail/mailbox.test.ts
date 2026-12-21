import { describe, expect, it } from "vitest";
import { INITIAL_LOGIN_STATE, UNCLEAR_PAUSE_MS } from "../login/policy";
import { base64Encode, bytesToByteString, utf8Encode } from "./bytes";
import { fakeMail, fakeMailbox as setup, ok, PASSWORD, TEXT_STRUCTURE, USER } from "./testing";

const WITH_PDF = `(${TEXT_STRUCTURE}("application" "pdf" ("name" "blatt.pdf") NIL NIL "base64" 1400 NIL ("attachment" ("filename" "blatt.pdf")) NIL NIL) "mixed" ("boundary" "b") NIL NIL NIL)`;

describe("IMAP login safety", () => {
  it("sends the password once via AUTHENTICATE PLAIN with SASL-IR, never LOGIN, and stops without capability", async () => {
    const { mailbox, writes } = setup();
    ok(await mailbox.list("inbox", { count: 2 }));
    ok(await mailbox.list("inbox", { count: 2 }));
    const secret = base64Encode(utf8Encode(`\u0000${USER}\u0000${PASSWORD}`));
    const all = writes();
    expect(all.filter((w) => w.includes(secret))).toEqual([`a1 AUTHENTICATE PLAIN ${secret}\r\n`]);
    expect(all.some((w) => w.includes(PASSWORD) || /^\S+ LOGIN /i.test(w))).toBe(false);

    const noIr = setup({ capabilities: "IMAP4rev1 AUTH=LOGIN AUTH=PLAIN" });
    expect(await noIr.mailbox.list("inbox", { count: 5 })).toMatchObject({
      attempt: { outcome: { kind: "unclear", passwordSent: false } },
    });
    expect(noIr.writes().some((w) => /AUTHENTICATE|LOGIN /.test(w))).toBe(false);
  });

  it("locks every service on rejection, pauses 24 h on unclear answer, and sends nothing without password", async () => {
    const rejected = setup({ password: "falsch" });
    expect(await rejected.mailbox.list("inbox", { count: 5 })).toEqual({
      kind: "login-failed",
      attempt: { kind: "done", outcome: { kind: "rejected" } },
    });
    expect(rejected.store.value.rejectedAt).toBe(rejected.time.now);
    const again = setup({ store: rejected.store, trigger: "user" });
    expect(await again.mailbox.list("inbox", { count: 5 })).toEqual({
      kind: "login-failed",
      attempt: { kind: "refused", reason: "rejected" },
    });
    expect(again.sockets.opened("imap")).toBe(0);

    const intercept = (line: string, tag: string) =>
      line.includes("AUTHENTICATE") ? `${tag} NO [ALERT] Service temporarily limited\r\n` : null;
    const unclear = setup({ intercept });
    expect(await unclear.mailbox.list("inbox", { count: 5 })).toMatchObject({
      attempt: { outcome: { kind: "unclear", passwordSent: true } },
    });
    expect(unclear.store.value.services.mail.pausedUntil).toBe(unclear.time.now + UNCLEAR_PAUSE_MS);
    expect(await setup({ store: unclear.store }).mailbox.list("inbox", { count: 5 })).toEqual({
      kind: "login-failed",
      attempt: { kind: "refused", reason: "paused" },
    });

    const empty = setup({ password: "" });
    expect(await empty.mailbox.list("inbox", { count: 5 })).toEqual({
      kind: "login-failed",
      attempt: { kind: "done", outcome: { kind: "missing-credentials" } },
    });
    expect(empty.writes().some((w) => w.includes("AUTHENTICATE"))).toBe(false);
    expect(empty.store.value).toEqual(INITIAL_LOGIN_STATE);
  });
});

describe("IMAP reading and fail-closed", () => {
  it("lists newest first, opens mail setting \\Seen only in inbox, downloads attachments within limit and logs out", async () => {
    const huge = fakeMail(2, { bodystructure: WITH_PDF.replace("1400", String(50 * 1024 * 1024)) });
    const withPdf = fakeMail(1, { bodystructure: WITH_PDF, parts: { "1": "Hallo", "2": "JVBERi0x\r\nLjQK\r\n" } });
    const { mailbox, folders, writes } = setup({
      folders: { INBOX: [withPdf, huge], "Mail/sent": [fakeMail(3, { flags: [] })] },
    });

    const page = ok(await mailbox.list("inbox", { count: 2 }));
    expect(page.mails.map((m) => m.uid)).toEqual([2, 1]);
    const msg = ok(await mailbox.open("inbox", 1));
    expect([msg.summary.seen, msg.attachments[0]?.fileName]).toEqual([true, "blatt.pdf"]);
    expect(folders.INBOX?.[0]?.flags).toContain("\\Seen");
    expect(ok(await mailbox.open("sent", 3)).summary.seen).toBe(false);
    expect(bytesToByteString(ok(await mailbox.attachment("inbox", 1, "2")))).toBe("%PDF-1.4\n");
    expect(await mailbox.attachment("inbox", 2, "2")).toEqual({ kind: "too-large", bytes: 39_321_600 });
    await mailbox.close();
    expect(writes().at(-1)).toMatch(/^a\d+ LOGOUT\r\n$/);
  });

  it("reports malformed server answers as unknown, never an empty list", async () => {
    const bad = (line: string, tag: string) => (line.includes("UID SEARCH ALL") ? `${tag} OK nothing\r\n` : null);
    expect(await setup({ intercept: bad }).mailbox.list("inbox", { count: 2 })).toEqual({
      kind: "unknown",
      signature: "UID SEARCH without SEARCH",
    });
  });
});
