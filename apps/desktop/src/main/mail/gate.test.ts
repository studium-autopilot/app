import { afterEach, describe, expect, it } from "vitest";
import type { OutgoingMail } from "@studium-autopilot/uni";
import { mailRig, plainToken, PLACEHOLDER, SECRET, USER, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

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

describe("mail password gate (PLAIN-after-TLS only)", () => {
  it("injects the password only into IMAP AUTHENTICATE PLAIN and SMTP AUTH PLAIN after STARTTLS, never to the renderer", async () => {
    rig = await mailRig();
    const mailbox = rig.mailbox();
    expect((await mailbox.list("inbox", { count: 10 })).kind).toBe("ok");
    expect(rig.imap.received.filter((c) => c.text.includes(plainToken(SECRET)))).toEqual([
      { tls: true, text: `a1 AUTHENTICATE PLAIN ${plainToken(SECRET)}\r\n` },
    ]);
    expect(rig.rendererRead()).not.toContain(SECRET);
    expect(rig.rendererRead()).not.toContain(plainToken(SECRET));

    expect(await mailbox.send(MAIL)).toEqual({ kind: "ok", value: { savedToSent: true } });
    expect(rig.smtp.received.filter((c) => !c.tls).map((c) => c.text)).toEqual([
      "EHLO [127.0.0.1]\r\n",
      "STARTTLS\r\n",
    ]);
    expect(rig.smtp.received.filter((c) => c.text.includes(plainToken(SECRET)))).toEqual([
      { tls: true, text: `AUTH PLAIN ${plainToken(SECRET)}\r\n` },
    ]);
    await mailbox.close();
  });

  it("refuses placeholder in mail body, masks server echo of password, and refuses renderer LOGIN or plaintext AUTH", async () => {
    rig = await mailRig({
      imap: {
        intercept: (line, tag) =>
          line.includes("AUTHENTICATE") ? `${tag} NO [AUTHENTICATIONFAILED] ${line} (${SECRET})\r\n` : null,
      },
    });
    const mailbox = rig.mailbox();
    expect((await mailbox.list("inbox", { count: 10 })).kind).toBe("login-failed");
    expect(rig.rendererRead()).not.toContain(SECRET);
    expect(rig.rendererRead()).not.toContain(plainToken(SECRET));
    await mailbox.close();
    await rig.close();
    rig = null;

    rig = await mailRig();
    const box2 = rig.mailbox();
    expect(await box2.send({ ...MAIL, text: `${PLACEHOLDER}\n` })).toMatchObject({
      kind: "unavailable",
      error: "blocked-host",
    });
    expect(rig.smtp.all()).not.toContain(PLACEHOLDER);
    await box2.close();

    const imap = await rig.sockets.open("imap");
    await imap.read(5_000);
    await expect(
      imap.write(new Uint8Array(Buffer.from(`a1 LOGIN ${USER} ${SECRET}\r\n`, "latin1"))),
    ).rejects.toMatchObject({ kind: "blocked-host" });
    const smtp = await rig.sockets.open("smtp");
    await smtp.read(5_000);
    await expect(
      smtp.write(new Uint8Array(Buffer.from(`AUTH PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"))),
    ).rejects.toMatchObject({ kind: "blocked-host" });
  });
});
