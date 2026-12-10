import { connect, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { isUniError } from "@studium-autopilot/uni";
import { connectWire } from "./connect";
import { mailRig, plainToken, PLACEHOLDER, SECRET, type MailRig } from "./testing/mailRig";
import { createWriteGuard } from "./writeGuard";

let rig: MailRig | null = null;
let server: Server | null = null;
const accepted: Socket[] = [];
afterEach(async () => {
  await rig?.close();
  rig = null;
  for (const socket of accepted.splice(0)) socket.destroy();
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(null)));
  server = null;
});

const text = (bytes: Uint8Array | null) => (bytes ? Buffer.from(bytes).toString("latin1") : null);
const line = (value: string) => new Uint8Array(Buffer.from(value, "latin1"));
const kindOf = (error: unknown) => (isUniError(error) ? error.kind : String(error));

describe("the login waits for every answer owed before it", () => {
  it("refuses an IMAP login pipelined behind a command whose answer hasn't come: that answer would be read as the login's", async () => {
    // The server holds back its answer to CAPABILITY, as a slow one does.
    rig = await mailRig({ imap: { intercept: (sent) => (sent.includes("CAPABILITY") ? { reply: "" } : null) } });
    const socket = await rig.sockets.open("imap");
    await socket.read(5_000);
    await socket.write(line("a1 CAPABILITY\r\n"));
    const login = line(`a2 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`);
    expect(await socket.write(login).then(() => null, kindOf)).toBe("blocked-host");
    expect(rig.storedReads()).toBe(0);
    expect(rig.imap.all()).not.toContain(plainToken(SECRET));
  });

  it("takes the IMAP login once the earlier command was answered", async () => {
    rig = await mailRig();
    const socket = await rig.sockets.open("imap");
    await socket.read(5_000);
    await socket.write(line("a1 CAPABILITY\r\n"));
    let seen = "";
    while (!seen.includes("a1 OK")) seen += text(await socket.read(5_000)) ?? "";
    await socket.write(line(`a2 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`));
    expect(rig.storedReads()).toBe(1);
    await socket.close();
  });

  it("refuses STARTTLS while SMTP still owes an answer", async () => {
    rig = await mailRig();
    const socket = await rig.sockets.open("smtp");
    await socket.read(5_000);
    await socket.write(line("STARTTLS\r\n"));
    // Not read yet, and maybe not even arrived: either way the handshake waits for nothing owed in plain text.
    expect(await socket.startTls().then(() => null, kindOf)).toBe("protocol");
  });

  it("runs two reads one after the other instead of letting one take the other's wake-up", async () => {
    rig = await mailRig();
    const socket = await rig.sockets.open("imap");
    const reads = [socket.read(5_000), socket.read(2_000)];
    await socket.write(line("a1 NOOP\r\n"));
    const [first, second] = await Promise.all(reads.map((read) => read.then(text, kindOf)));
    expect(first).toContain("OK");
    expect(second === "timeout" || (second ?? "").includes("a1 OK")).toBe(true);
    await socket.close();
  });
});

describe("the SMTP write guard around STARTTLS", () => {
  it("takes STARTTLS only alone in its write, and nothing after it until the handshake", () => {
    for (const write of ["NOOP\r\nSTARTTLS\r\n", "STARTTLS\r\nSTARTTLS\r\n", "STARTTLS\r\nNOOP\r\n"]) {
      expect(createWriteGuard("smtp", PLACEHOLDER).check(line(write)), write).toEqual({ kind: "refuse" });
    }
    const guard = createWriteGuard("smtp", PLACEHOLDER);
    expect(guard.check(line("STARTTLS\r\n"))).toEqual({ kind: "pass" });
    expect(guard.check(line("NOOP\r\n"))).toEqual({ kind: "refuse" });
    expect(guard.mayStartTls()).toBe(false);
    const twice = createWriteGuard("smtp", PLACEHOLDER);
    twice.check(line("STARTTLS\r\n"));
    expect(twice.check(line("STARTTLS\r\n"))).toEqual({ kind: "refuse" });
  });
});

describe("a connection the server ends during the handshake", () => {
  it("fails at once instead of waiting out the connect limit", async () => {
    server = createServer((socket) => {
      accepted.push(socket.on("error", () => undefined));
      socket.end();
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const started = Date.now();
    const events = { data: () => undefined, end: () => undefined, failed: () => undefined };
    const net = { dial: () => connect({ host: "127.0.0.1", port }) };
    expect(await connectWire(net, "imap", events).then(() => null, kindOf)).toBe("network");
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
