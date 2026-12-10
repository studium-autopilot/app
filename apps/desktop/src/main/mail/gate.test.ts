import { afterEach, describe, expect, it } from "vitest";
import type { OutgoingMail } from "@studium-autopilot/uni";
import { mailRig, plainToken, PLACEHOLDER, SECRET, USER, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

const MAIL: OutgoingMail = {
  from: { name: "Alex Beispiel", address: "alex.beispiel@student.example.org" },
  to: [{ name: null, address: "lena@example.org" }],
  cc: [],
  bcc: [],
  subject: "Tutorium",
  text: "Hallo Lena,\nbis Montag.\n",
  inReplyTo: null,
  references: [],
  attachments: [],
};

describe("the Postfach's login through the main process", () => {
  it("puts the stored password only into IMAP's AUTHENTICATE PLAIN, read once, and never hands it to the renderer", async () => {
    rig = await mailRig();
    const mailbox = rig.mailbox();
    const page = await mailbox.list("inbox", { count: 10 });
    expect(page.kind).toBe("ok");
    const server = rig.imap.received;
    const withPassword = server.filter((chunk) => chunk.text.includes(plainToken(SECRET)));
    expect(withPassword).toEqual([{ tls: true, text: `a1 AUTHENTICATE PLAIN ${plainToken(SECRET)}\r\n` }]);
    // Not the password itself, not the placeholder or its credential, anywhere else on the wire.
    expect(count(rig.imap.all(), SECRET)).toBe(0);
    expect(rig.imap.all()).not.toContain(PLACEHOLDER);
    expect(rig.imap.all()).not.toContain(plainToken(PLACEHOLDER));
    expect(rig.storedReads()).toBe(1);
    expect(rig.rendererRead()).toContain("FETCH");
    expect(rig.rendererRead()).not.toContain(SECRET);
    expect(rig.rendererRead()).not.toContain(plainToken(SECRET));
    expect(rig.state().services.mail?.pausedUntil ?? null).toBe(null);
    await mailbox.close();
  });

  it("sends a mail with SMTP's AUTH PLAIN after STARTTLS only, the password in that line and not in the mail", async () => {
    rig = await mailRig();
    const mailbox = rig.mailbox();
    const sent = await mailbox.send(MAIL);
    expect(sent).toEqual({ kind: "ok", value: { savedToSent: true } });
    const smtp = rig.smtp.received;
    expect(smtp.filter((chunk) => !chunk.tls).map((chunk) => chunk.text)).toEqual(["EHLO [127.0.0.1]\r\n", "STARTTLS\r\n"]);
    const withPassword = smtp.filter((chunk) => chunk.text.includes(plainToken(SECRET)));
    expect(withPassword).toEqual([{ tls: true, text: `AUTH PLAIN ${plainToken(SECRET)}\r\n` }]);
    const auth = smtp.indexOf(withPassword[0]!);
    expect(smtp.findIndex((chunk) => chunk.text.startsWith("DATA"))).toBeGreaterThan(auth);
    expect(rig.smtp.all()).toContain("Hallo Lena,");
    expect(count(rig.smtp.all(), SECRET)).toBe(0);
    expect(rig.smtp.all()).not.toContain(PLACEHOLDER);
    expect(rig.rendererRead()).not.toContain(plainToken(SECRET));
    await mailbox.close();
  });

  it("refuses a mail that carries the placeholder: the connection ends before its text goes out", async () => {
    rig = await mailRig();
    const mailbox = rig.mailbox();
    const sent = await mailbox.send({ ...MAIL, text: `${PLACEHOLDER}\n` });
    expect(sent).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(rig.smtp.all()).not.toContain(PLACEHOLDER);
    expect(rig.smtp.all()).not.toContain("Subject: Tutorium");
    await mailbox.close();
  });

  it("masks the password in what the server sends back, also when it echoes the login line", async () => {
    rig = await mailRig({
      imap: {
        intercept: (line, tag) => (line.includes("AUTHENTICATE") ? `${tag} NO [AUTHENTICATIONFAILED] Unknown: ${line} (${SECRET})\r\n` : null),
      },
    });
    const mailbox = rig.mailbox();
    expect((await mailbox.list("inbox", { count: 10 })).kind).toBe("login-failed");
    expect(rig.rendererRead()).toContain("AUTHENTICATIONFAILED");
    expect(rig.rendererRead()).not.toContain(SECRET);
    expect(rig.rendererRead()).not.toContain(plainToken(SECRET));
    expect(rig.rendererRead()).toContain("*".repeat(plainToken(SECRET).length));
    await mailbox.close();
  });

  it("masks only up to the answer to the login: a guess the renderer appends and fetches back afterwards comes back as sent", async () => {
    // A server that echoes the login line, the password and the credential in an untagged line before its OK.
    rig = await mailRig({
      wrapImap: (inner) => ({
        greeting: inner.greeting,
        line(line, connection) {
          const answer = inner.line(line, connection);
          return line.includes("AUTHENTICATE") && typeof answer === "string" ? `* OK echo ${line} (${SECRET})\r\n${answer}` : answer;
        },
      }),
    });
    const socket = await rig.sockets.open("imap");
    let got = "";
    const until = async (needle: string) => {
      while (!got.includes(needle)) {
        const bytes = await socket.read(5_000);
        if (!bytes) break;
        got += Buffer.from(bytes).toString("latin1");
      }
      const upTo = got.slice(0, got.indexOf(needle) + needle.length);
      got = got.slice(upTo.length);
      return upTo;
    };
    const send = (text: string) => socket.write(new Uint8Array(Buffer.from(text, "latin1")));
    await until("ready\r\n");
    await send(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`);
    const answer = await until("a1 OK");
    expect(answer).toContain(`* OK echo a1 AUTHENTICATE PLAIN ${"*".repeat(plainToken(SECRET).length)} (${"*".repeat(SECRET.length)})`);
    expect(answer).not.toContain(SECRET);
    // Two guesses, one of them right: both come back as they went, so neither tells the renderer anything.
    const body = `Rate: geraten1\r\nRate: ${SECRET}\r\n`;
    await send(`a2 APPEND "INBOX" () {${body.length}}\r\n`);
    await until("+ go ahead\r\n");
    await send(`${body}\r\n`);
    await until("a2 OK");
    await send(`a3 SELECT "INBOX"\r\n`);
    await until("a3 OK");
    await send("a4 UID FETCH 4 (BODY.PEEK[])\r\n");
    expect(await until("a4 OK")).toContain(`{${body.length}}\r\n${body}`);
    await socket.close();
  });

  it("masks only up to the answer to the login also when more follows it in the same chunk", async () => {
    // A server that sends the echo, its OK and data behind it (as for a FETCH the renderer wrote right after the login) in one go.
    const body = `Rate: geraten1\r\nRate: ${SECRET}\r\n`;
    rig = await mailRig({
      wrapImap: (inner) => ({
        greeting: inner.greeting,
        line(line, connection) {
          const answer = inner.line(line, connection);
          if (!line.includes("AUTHENTICATE") || typeof answer !== "string") return answer;
          return `* OK echo (${SECRET})\r\n${answer}* 4 FETCH (UID 4 BODY[] {${body.length}}\r\n${body})\r\n`;
        },
      }),
    });
    const socket = await rig.sockets.open("imap");
    let got = "";
    while (!got.includes("ready\r\n")) got += Buffer.from((await socket.read(5_000)) ?? new Uint8Array()).toString("latin1");
    await socket.write(new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1")));
    while (!got.includes(`${body})\r\n`)) {
      const bytes = await socket.read(5_000);
      if (!bytes) break;
      got += Buffer.from(bytes).toString("latin1");
    }
    const [answer = "", after = ""] = got.split(/(?<=a1 OK[^\n]*\n)/);
    expect(answer).toContain(`* OK echo (${"*".repeat(SECRET.length)})`);
    expect(answer).not.toContain(SECRET);
    // Both guesses come back as they went, the right one too.
    expect(after).toContain(`{${body.length}}\r\n${body})`);
    await socket.close();
  });

  it("refuses the stored password with another user name, or when none is stored", async () => {
    for (const stored of [{ username: "zxother9", password: SECRET }, null]) {
      rig = await mailRig({ stored });
      const mailbox = rig.mailbox();
      expect(await mailbox.list("inbox", { count: 10 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
      expect(rig.imap.all()).not.toContain("AUTHENTICATE");
      await mailbox.close();
      await rig.close();
      rig = null;
    }
  });

  it("refuses a login the renderer writes with a password of its own, IMAP LOGIN included", async () => {
    rig = await mailRig();
    const socket = await rig.sockets.open("imap");
    await socket.read(5_000);
    await expect(socket.write(new Uint8Array(Buffer.from(`a1 LOGIN ${USER} ${SECRET}\r\n`, "latin1")))).rejects.toMatchObject({ kind: "blocked-host" });
    const other = await rig.sockets.open("imap");
    await other.read(5_000);
    await expect(other.write(new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken("geraten")}\r\n`, "latin1")))).rejects.toMatchObject({ kind: "blocked-host" });
    expect(rig.imap.all()).toBe("");
  });
});
