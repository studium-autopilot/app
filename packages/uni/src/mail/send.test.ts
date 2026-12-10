import { describe, expect, it } from "vitest";
import { base64Encode, bytesToByteString, utf8Encode } from "./bytes";
import { composeMail } from "./compose";
import { MailProtocolError } from "./failure";
import { dotStuff, submitMail } from "./smtpSubmit";
import { fakeMailbox, ok, PASSWORD, START, USER } from "./testing";
import type { OutgoingMail } from "./types";

const SECRET = base64Encode(utf8Encode(`\u0000${USER}\u0000${PASSWORD}`));

function outgoing(change: Partial<OutgoingMail> = {}): OutgoingMail {
  return {
    from: { name: "Max Muster", address: "max@example.com" },
    to: [{ name: "Erika Musterfrau", address: "erika@example.org" }],
    cc: [{ name: null, address: "tutor@example.org" }],
    bcc: [{ name: null, address: "geheim@example.net" }],
    subject: "Abgabe", text: "Hallo,\n.punkt am Zeilenanfang\n..zwei\n", inReplyTo: null, references: [], attachments: [], ...change,
  };
}

describe("send", () => {
  it("upgrades to TLS before the password, sends to every recipient, dot-stuffs, and keeps the copy in Mail/sent", async () => {
    const { mailbox, sockets, writes, received, folders } = fakeMailbox();
    const mail = outgoing();
    expect(await mailbox.send(mail)).toEqual({ kind: "ok", value: { savedToSent: true } });
    const smtp = writes("smtp");
    const data = smtp.find((write) => write.includes("Subject: Abgabe"));
    const commands = smtp.filter((write) => write !== data).map((write) => write.replace(SECRET, "<secret>").trim());
    expect(commands).toEqual([
      "EHLO [127.0.0.1]", "STARTTLS", "EHLO [127.0.0.1]", "AUTH PLAIN <secret>",
      expect.stringMatching(/^MAIL FROM:<max@example\.com> SIZE=\d+$/),
      "RCPT TO:<erika@example.org>", "RCPT TO:<tutor@example.org>", "RCPT TO:<geheim@example.net>", "DATA", "QUIT",
    ]);
    expect(data?.endsWith("\r\n.\r\n")).toBe(true);
    expect(sockets.connections.find((connection) => connection.server === "smtp")?.tls).toBe(true);
    const all = [...smtp, ...writes("imap")];
    expect(all.filter((write) => write.includes(SECRET))).toHaveLength(2); // SMTP AUTH and IMAP AUTHENTICATE, once each
    expect(all.some((write) => write.includes(PASSWORD))).toBe(false);
    const delivered = received[0] ?? "";
    expect(delivered).toContain("\r\n..punkt am Zeilenanfang\r\n...zwei\r\n");
    expect(delivered).not.toContain("geheim@example.net");
    const copy = folders["Mail/sent"]?.[0];
    // The same bytes as sent, before dot-stuffing.
    expect([copy?.flags, copy?.parts[""]]).toEqual([["\\Seen"], delivered.replace(/\r\n\./g, "\r\n")]);
  });

  it("never authenticates without STARTTLS; that pauses background mail logins but doesn't stop a tap's reading", async () => {
    const { mailbox, writes, store, time } = fakeMailbox({ trigger: "user", smtp: { starttls: false } });
    expect(await mailbox.send(outgoing())).toMatchObject({ kind: "login-failed", attempt: { outcome: { kind: "unclear", passwordSent: false } } });
    expect(writes("smtp").some((write) => write.startsWith("AUTH"))).toBe(false);
    expect(store.value.services.mail.pausedUntil).toBeGreaterThan(time.now);
    expect((await mailbox.list("inbox", { count: 1 })).kind).toBe("ok");
  });

  it("stops when bytes arrive between STARTTLS and the handshake", async () => {
    const intercept = (line: string) => (line === "STARTTLS" ? "220 Ready\r\n250 injected\r\n" : null);
    const { mailbox, writes } = fakeMailbox({ smtp: { intercept } });
    expect(await mailbox.send(outgoing())).toMatchObject({ attempt: { outcome: { kind: "unclear", passwordSent: false } } });
    expect(writes("smtp").some((write) => write.startsWith("AUTH"))).toBe(false);
  });

  it("is unavailable when STARTTLS is refused for now", async () => {
    const intercept = (line: string) => (line === "STARTTLS" ? "454 4.7.0 TLS not available\r\n" : null);
    expect(await fakeMailbox({ smtp: { intercept } }).mailbox.send(outgoing())).toEqual({ kind: "unavailable", error: null });
  });

  it("records a rejected password (535) for every service", async () => {
    const { mailbox, store, time } = fakeMailbox({ password: "falsch" });
    expect(await mailbox.send(outgoing())).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: { kind: "rejected" } } });
    expect(store.value.rejectedAt).toBe(time.now);
    expect(await mailbox.list("inbox", { count: 1 })).toMatchObject({ kind: "login-failed" });
  });

  it("sends nothing when a recipient is refused", async () => {
    const { mailbox, writes, received, folders } = fakeMailbox({ smtp: { refuse: ["tutor@example.org"] } });
    expect(await mailbox.send(outgoing())).toEqual({ kind: "recipients-refused", addresses: ["tutor@example.org"] });
    expect(writes("smtp").some((write) => write === "DATA\r\n")).toBe(false);
    expect(writes("smtp")).toContain("RSET\r\n");
    expect([received, folders["Mail/sent"]]).toEqual([[], []]);
  });

  it("refuses unusable addresses and oversized mail before connecting", async () => {
    const { mailbox, sockets } = fakeMailbox();
    expect(await mailbox.send(outgoing({ to: [{ name: null, address: "erika@example.org>\r\nRCPT TO:<x@example.org" }] }))).toEqual({
      kind: "recipients-refused", addresses: ["erika@example.org>\r\nRCPT TO:<x@example.org"],
    });
    expect(await mailbox.send(outgoing({ from: { name: null, address: "kaputt" } }))).toEqual({ kind: "refused", code: "501 5.1.7" });
    expect(await mailbox.send(outgoing({ to: [], cc: [], bcc: [] }))).toEqual({ kind: "recipients-refused", addresses: [] });
    const big = { fileName: "gross.bin", mimeType: "application/octet-stream", bytes: new Uint8Array(26 * 1024 * 1024) };
    expect(await mailbox.send(outgoing({ attachments: [big] }))).toEqual({ kind: "too-large", bytes: 26 * 1024 * 1024 });
    expect(sockets.connections).toHaveLength(0);
  });

  it("refuses a mail over the server's SIZE without starting the transaction", async () => {
    const intercept = (line: string, connection: { tls: boolean }) =>
      connection.tls && line.startsWith("EHLO") ? "250-smtp.example.org\r\n250-SIZE 100\r\n250 AUTH PLAIN\r\n" : null;
    const { mailbox, writes } = fakeMailbox({ smtp: { intercept } });
    expect(await mailbox.send(outgoing())).toMatchObject({ kind: "too-large" });
    expect(writes("smtp").some((write) => write.startsWith("MAIL FROM"))).toBe(false);
  });

  it("reports a refused mail with its code, and a sent copy that failed as not saved", async () => {
    const refusing = fakeMailbox({ smtp: { intercept: (line) => (line.startsWith("MAIL FROM") ? "554 5.7.1 Rejected\r\n" : null) } });
    expect(await refusing.mailbox.send(outgoing())).toEqual({ kind: "refused", code: "554 5.7.1" });
    const noSent = fakeMailbox({ folders: { INBOX: [] } });
    expect(await noSent.mailbox.send(outgoing())).toEqual({ kind: "ok", value: { savedToSent: false } });
  });

  it("waits out the 30 s between two SMTP connections instead of failing the second send", async () => {
    const { mailbox, time, sockets } = fakeMailbox();
    ok(await mailbox.send(outgoing()));
    const afterFirst = time.now;
    ok(await mailbox.send(outgoing()));
    expect(sockets.opened("smtp")).toBe(2);
    expect(time.now - afterFirst).toBeGreaterThanOrEqual(30_000 - (afterFirst - START));
  });
});

describe("submitMail", () => {
  it("refuses an address with a line break before any command goes out", async () => {
    const written: string[] = [];
    let closed = false;
    const session = {
      socket: {
        write: async (bytes: Uint8Array) => void written.push(bytesToByteString(bytes)),
        read: async () => null,
        startTls: async () => undefined,
        close: async () => void (closed = true),
      },
      reader: { line: async () => null, bytes: async () => null, buffered: () => 0 },
      extensions: new Set<string>(),
      sizeLimit: null,
    };
    for (const envelope of [
      { from: "max@example.com", recipients: ["erika@example.org>\r\nRCPT TO:<alle@example.org"] },
      { from: "max@example.com\r\nRSET", recipients: ["erika@example.org"] },
    ]) {
      await expect(submitMail(session, envelope, utf8Encode("x"))).rejects.toBeInstanceOf(MailProtocolError);
    }
    expect(written.filter((line) => /MAIL|RCPT|RSET/.test(line))).toEqual([]);
    expect(closed).toBe(true);
  });
});

describe("dotStuff", () => {
  it("doubles a leading dot on every line and ends with the terminator", () => {
    const stuffed = (text: string) => bytesToByteString(dotStuff(utf8Encode(text)));
    expect(stuffed(".a\r\nb\r\n.\r\n..c\r\n")).toBe("..a\r\nb\r\n..\r\n...c\r\n.\r\n");
    expect(stuffed("no break")).toBe("no break\r\n.\r\n");
    const composed = composeMail(outgoing(), { clock: { now: () => START }, random: () => 0 });
    expect(bytesToByteString(dotStuff(composed)).endsWith("\r\n.\r\n")).toBe(true);
  });
});
