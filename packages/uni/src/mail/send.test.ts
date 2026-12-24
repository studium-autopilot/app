import { describe, expect, it } from "vitest";
import { base64Encode, bytesToByteString, utf8Encode } from "./bytes";
import { MailProtocolError } from "./failure";
import { dotStuff, submitMail } from "./smtpSubmit";
import { fakeMailbox, PASSWORD, USER } from "./testing";
import type { OutgoingMail } from "./types";

const SECRET = base64Encode(utf8Encode(`\u0000${USER}\u0000${PASSWORD}`));

function outgoing(change: Partial<OutgoingMail> = {}): OutgoingMail {
  return {
    from: { name: "Max Muster", address: "max@example.com" },
    to: [{ name: "Erika Musterfrau", address: "erika@example.org" }],
    cc: [{ name: null, address: "tutor@example.org" }],
    bcc: [{ name: null, address: "geheim@example.net" }],
    subject: "Abgabe",
    text: "Hallo,\n.punkt\n..zwei\n",
    inReplyTo: null,
    references: [],
    attachments: [],
    ...change,
  };
}

describe("SMTP send safety", () => {
  it("runs STARTTLS before AUTH PLAIN, dot-stuffs, hides Bcc and saves to Mail/sent", async () => {
    const { mailbox, sockets, writes, received, folders } = fakeMailbox();
    expect(await mailbox.send(outgoing())).toEqual({ kind: "ok", value: { savedToSent: true } });
    const smtp = writes("smtp");
    const data = smtp.find((w) => w.includes("Subject: Abgabe"));
    expect(smtp.filter((w) => w !== data).map((w) => w.replace(SECRET, "<secret>").trim())).toEqual([
      "EHLO [127.0.0.1]",
      "STARTTLS",
      "EHLO [127.0.0.1]",
      "AUTH PLAIN <secret>",
      expect.stringMatching(/^MAIL FROM:<max@example\.com> SIZE=\d+$/),
      "RCPT TO:<erika@example.org>",
      "RCPT TO:<tutor@example.org>",
      "RCPT TO:<geheim@example.net>",
      "DATA",
      "QUIT",
    ]);
    expect(sockets.connections.find((c) => c.server === "smtp")?.tls).toBe(true);
    expect([...smtp, ...writes("imap")].some((w) => w.includes(PASSWORD))).toBe(false);
    expect(received[0]).toContain("\r\n..punkt\r\n...zwei\r\n");
    expect(received[0]).not.toContain("geheim@example.net");
    expect(folders["Mail/sent"]?.[0]?.flags).toEqual(["\\Seen"]);
  });

  it("never authenticates without STARTTLS or after injected pre-TLS bytes, and locks on 535", async () => {
    const noTls = fakeMailbox({ trigger: "user", smtp: { starttls: false } });
    expect(await noTls.mailbox.send(outgoing())).toMatchObject({
      kind: "login-failed",
      attempt: { outcome: { kind: "unclear", passwordSent: false } },
    });
    expect(noTls.writes("smtp").some((w) => w.startsWith("AUTH"))).toBe(false);

    const injected = fakeMailbox({
      smtp: { intercept: (line) => (line === "STARTTLS" ? "220 Ready\r\n250 injected\r\n" : null) },
    });
    expect(await injected.mailbox.send(outgoing())).toMatchObject({
      attempt: { outcome: { kind: "unclear", passwordSent: false } },
    });
    expect(injected.writes("smtp").some((w) => w.startsWith("AUTH"))).toBe(false);

    const badPw = fakeMailbox({ password: "falsch" });
    expect(await badPw.mailbox.send(outgoing())).toEqual({
      kind: "login-failed",
      attempt: { kind: "done", outcome: { kind: "rejected" } },
    });
    expect(badPw.store.value.rejectedAt).toBe(badPw.time.now);
  });

  it("blocks recipient/sender injection, oversized mail and refused recipients before DATA", async () => {
    const { mailbox, sockets } = fakeMailbox();
    expect(
      await mailbox.send(outgoing({ to: [{ name: null, address: "erika@example.org>\r\nRCPT TO:<x@example.org" }] })),
    ).toMatchObject({ kind: "recipients-refused" });
    expect(await mailbox.send(outgoing({ from: { name: null, address: "kaputt" } }))).toEqual({
      kind: "refused",
      code: "501 5.1.7",
    });
    expect(
      await mailbox.send(
        outgoing({
          attachments: [
            { fileName: "g.bin", mimeType: "application/octet-stream", bytes: new Uint8Array(26 * 1024 * 1024) },
          ],
        }),
      ),
    ).toMatchObject({ kind: "too-large" });
    expect(sockets.connections).toHaveLength(0);

    const refused = fakeMailbox({ smtp: { refuse: ["tutor@example.org"] } });
    expect(await refused.mailbox.send(outgoing())).toEqual({
      kind: "recipients-refused",
      addresses: ["tutor@example.org"],
    });
    expect(refused.writes("smtp").some((w) => w === "DATA\r\n")).toBe(false);

    const written: string[] = [];
    const session = {
      socket: {
        write: async (b: Uint8Array) => void written.push(bytesToByteString(b)),
        read: async () => null,
        startTls: async () => undefined,
        close: async () => undefined,
      },
      reader: { line: async () => null, bytes: async () => null, buffered: () => 0 },
      extensions: new Set<string>(),
      sizeLimit: null,
    };
    await expect(
      submitMail(session, { from: "max@example.com\r\nRSET", recipients: ["erika@example.org"] }, utf8Encode("x")),
    ).rejects.toBeInstanceOf(MailProtocolError);
    expect(written.filter((line) => /MAIL|RCPT|RSET/.test(line))).toEqual([]);
    expect(bytesToByteString(dotStuff(utf8Encode(".a\r\n.\r\n")))).toBe("..a\r\n..\r\n.\r\n");
  });

  it("tells a refused sender and a mail that may have arrived from a refused recipient and an outage", async () => {
    const sender = fakeMailbox({
      smtp: {
        intercept: (line) => (line.startsWith("RCPT") ? "553 5.7.1 Sender address rejected: not owned\r\n" : null),
      },
    });
    expect(await sender.mailbox.send(outgoing())).toEqual({ kind: "refused", code: "553 5.7.1" });

    const lost = fakeMailbox({
      smtp: {
        intercept: (line) =>
          line === "DATA" ? { reply: "354 go\r\n", collect: { until: "\r\n.\r\n" }, onBytes: () => "" } : null,
      },
    });
    expect(await lost.mailbox.send(outgoing())).toEqual({ kind: "interrupted" });
    expect(lost.folders["Mail/sent"]).toEqual([]);
  });
});
