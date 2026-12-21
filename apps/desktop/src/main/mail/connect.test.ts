import { createServer, connect, type AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { isUniError } from "@studium-autopilot/uni";
import { createMailGate } from "./gate";
import { mailRig, PLACEHOLDER, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

const read = (socket: { read(timeoutMs: number): Promise<Uint8Array | null> }) =>
  socket.read(5_000).then((bytes) => (bytes ? Buffer.from(bytes).toString("latin1") : null));
const line = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));
const kindOf = (error: unknown) => (isUniError(error) ? error.kind : String(error));

describe("mail TLS and server allowlist", () => {
  it("connects only to the two fixed servers and speaks TLS to IMAP from the first byte", async () => {
    rig = await mailRig();
    await (await rig.sockets.open("imap")).close();
    await (await rig.sockets.open("smtp")).close();
    expect(rig.dialled).toEqual(["mailserv.uni-tuebingen.de:993", "smtpserv.uni-tuebingen.de:587"]);
    await expect(rig.bridge.open("mailserv.uni-tuebingen.de" as never)).rejects.toThrow(/bad mail server/);
    await rig.close();
    rig = null;

    const chunks: Buffer[] = [];
    const listener = createServer((socket) =>
      socket.once("data", (chunk: Buffer) => (chunks.push(chunk), socket.destroy())),
    );
    await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
    const port = (listener.address() as AddressInfo).port;
    const gate = createMailGate({
      net: { dial: () => connect({ host: "127.0.0.1", port }) },
      placeholder: PLACEHOLDER,
      readStoredLogin: async () => null,
      claimStored: async () => null,
    });
    await expect(gate.open("imap")).rejects.toSatisfy(isUniError);
    listener.close();
    expect(chunks[0]?.[0]).toBe(0x16);
    expect((chunks[0] ?? Buffer.alloc(0)).toString("latin1")).toContain("mailserv.uni-tuebingen.de");
  });

  it("refuses wrong-host, self-signed or untrusted certs on IMAP and SMTP STARTTLS, and refuses STARTTLS with unread bytes or on IMAP", async () => {
    for (const options of [
      { imapCert: "wronghost" as const },
      { imapCert: "selfsigned" as const },
      { ca: undefined },
    ]) {
      rig = await mailRig(options);
      expect(await rig.sockets.open("imap").then(() => null, kindOf)).toBe("network");
      expect(rig.imap.received).toEqual([]);
      await rig.close();
      rig = null;
    }

    rig = await mailRig({ smtpCert: "wronghost" });
    const smtp = await rig.sockets.open("smtp");
    await read(smtp);
    await smtp.write(line("EHLO [127.0.0.1]\r\n"));
    await read(smtp);
    await smtp.write(line("STARTTLS\r\n"));
    await read(smtp);
    expect(await smtp.startTls().then(() => null, kindOf)).toBe("network");
    expect(rig.smtp.all()).toBe("EHLO [127.0.0.1]\r\nSTARTTLS\r\n");
    await rig.close();
    rig = null;

    rig = await mailRig({ afterStartTls: "235 2.7.0 injected\r\n" });
    const injected = await rig.sockets.open("smtp");
    await read(injected);
    await injected.write(line("EHLO [127.0.0.1]\r\n"));
    await read(injected);
    await injected.write(line("STARTTLS\r\n"));
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(await injected.startTls().then(() => null, kindOf)).toBe("protocol");
    const imap = await rig.sockets.open("imap");
    await read(imap);
    expect(await imap.startTls().then(() => null, kindOf)).toBe("blocked-host");
  });
});
