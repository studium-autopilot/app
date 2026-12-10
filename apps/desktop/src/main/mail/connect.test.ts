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

describe("the mail connections the main process makes", () => {
  it("go to the two fixed hosts and ports only; the renderer names a server, never a host", async () => {
    rig = await mailRig();
    await (await rig.sockets.open("imap")).close();
    await (await rig.sockets.open("smtp")).close();
    expect(rig.dialled).toEqual(["mailserv.uni-tuebingen.de:993", "smtpserv.uni-tuebingen.de:587"]);
    for (const server of ["pop3", "mailserv.uni-tuebingen.de", "https://boese.example.org", { host: "boese.example.org", port: 25 }, null]) {
      await expect(rig.bridge.open(server as never), JSON.stringify(server)).rejects.toThrow(/bad mail server/);
    }
    expect(rig.dialled).toHaveLength(2);
  });

  it("are at most two per server at a time", async () => {
    rig = await mailRig();
    const [first] = [await rig.sockets.open("imap"), await rig.sockets.open("imap")];
    expect(await rig.sockets.open("imap").then(() => null, kindOf)).toBe("network");
    expect(rig.dialled).toHaveLength(2);
    await first!.close();
    await (await rig.sockets.open("imap")).close();
    expect(rig.dialled).toHaveLength(3);
  });

  it("speak TLS to IMAP from the first byte: the first thing on the wire is the ClientHello for the IMAP host", async () => {
    const chunks: Buffer[] = [];
    const listener = createServer((socket) => socket.once("data", (chunk: Buffer) => (chunks.push(chunk), socket.destroy())));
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
    const first = chunks[0] ?? Buffer.alloc(0);
    // A TLS handshake record (0x16) whose server name is the IMAP host; no IMAP command in clear text.
    expect(first[0]).toBe(0x16);
    expect(first.toString("latin1")).toContain("mailserv.uni-tuebingen.de");
    expect(first.toString("latin1")).not.toMatch(/CAPABILITY|AUTHENTICATE|LOGIN/);
  });

  it("refuse an IMAP server whose certificate is for another host, signed by nobody, or signed by a CA outside Node's bundled roots", async () => {
    for (const options of [{ imapCert: "wronghost" as const }, { imapCert: "selfsigned" as const }, { ca: undefined }]) {
      rig = await mailRig(options);
      const failure = await rig.sockets.open("imap").then(() => null, kindOf);
      expect(failure, JSON.stringify(options)).toBe("network");
      // Nothing decrypted reached the fake: not one command, let alone a password.
      expect(rig.imap.received, JSON.stringify(options)).toEqual([]);
      await rig.close();
      rig = null;
    }
  });

  it("upgrade SMTP only with a certificate for the SMTP host; a wrong one ends it before anything but EHLO and STARTTLS", async () => {
    for (const smtpCert of ["wronghost", "selfsigned"] as const) {
      rig = await mailRig({ smtpCert });
      const socket = await rig.sockets.open("smtp");
      expect(await read(socket)).toMatch(/^220 /);
      await socket.write(line("EHLO [127.0.0.1]\r\n"));
      expect(await read(socket)).toContain("STARTTLS");
      await socket.write(line("STARTTLS\r\n"));
      expect(await read(socket)).toMatch(/^220 /);
      expect(await socket.startTls().then(() => null, kindOf), smtpCert).toBe("network");
      await expect(socket.write(line(`AUTH PLAIN ${Buffer.from(`\u0000zxabc01\u0000${PLACEHOLDER}`).toString("base64")}\r\n`))).rejects.toSatisfy(isUniError);
      expect(rig.smtp.all(), smtpCert).toBe("EHLO [127.0.0.1]\r\nSTARTTLS\r\n");
      await rig.close();
      rig = null;
    }
  });

  it("refuse STARTTLS while plain-text bytes are unread: they would read as if they came over TLS", async () => {
    rig = await mailRig({ afterStartTls: "235 2.7.0 Authentication successful\r\n" });
    const socket = await rig.sockets.open("smtp");
    await read(socket);
    await socket.write(line("EHLO [127.0.0.1]\r\n"));
    await read(socket);
    await socket.write(line("STARTTLS\r\n"));
    // The 220 and the injected line, as they arrive; none of it read yet.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await socket.startTls().then(() => null, kindOf)).toBe("protocol");
  });

  it("allow STARTTLS only after the STARTTLS line, and never on IMAP", async () => {
    rig = await mailRig();
    const smtp = await rig.sockets.open("smtp");
    await read(smtp);
    expect(await smtp.startTls().then(() => null, kindOf)).toBe("blocked-host");
    const imap = await rig.sockets.open("imap");
    await read(imap);
    expect(await imap.startTls().then(() => null, kindOf)).toBe("blocked-host");
  });
});
