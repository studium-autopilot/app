/**
 * Test helper: the university's two mail servers as local fakes on real sockets, so the main process's own TLS and certificate
 * check run as in the app. packages/uni's small IMAP and SMTP servers (`src/mail/fakeServers.ts`) answer; this hosts them behind TLS
 * from the first byte (IMAP) or plain text that STARTTLS upgrades (SMTP), with a certificate from `certs/`: `mail` for both real
 * host names, signed by a test CA of its own (`ca.pem`; its key was deleted after signing), `wronghost` signed by the same CA for
 * another name, `selfsigned` for the right names but signed by nobody. Every chunk a fake receives is recorded with whether it
 * came over TLS, so tests can assert where the password went. Nothing here reaches a real host.
 */
import { readFileSync } from "node:fs";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { TLSSocket } from "node:tls";
import type { MailServer } from "@studium-autopilot/uni";
import type { Answer, ScriptedConnection, ScriptedServer } from "../../../../../../packages/uni/src/mail/testing";

export type CertName = "mail" | "wronghost" | "selfsigned";

const certFile = (name: string) => readFileSync(new URL(`./certs/${name}`, import.meta.url));
export const TEST_CA = certFile("ca.pem").toString("utf8");

export interface Received {
  tls: boolean;
  text: string;
}

export interface FakeHostOptions {
  server: MailServer;
  cert?: CertName;
  /** Plain text the SMTP fake slips in right after its answer to STARTTLS (an injection attempt). */
  afterStartTls?: string;
}

export interface FakeHost {
  port: number;
  /** Every chunk received, decoded as bytes (latin1), in order. */
  received: Received[];
  /** Everything received as one string. */
  all(): string;
  /** Hangs up on every open connection; the fake keeps listening. */
  dropAll(): void;
  close(): Promise<void>;
}

/** The fake server's side of one connection: lines, literals and DATA as packages/uni's scripted sockets handle them. */
function engine(
  scripted: ScriptedServer,
  connection: ScriptedConnection,
  io: { send(text: string): void; upgrade(): void; end(): void },
) {
  let pending = "";
  let collecting: { answer: Answer; buffer: string } | null = null;
  return (input: string): void => {
    pending += input;
    for (;;) {
      const want = collecting?.answer.collect;
      if (collecting && want) {
        collecting.buffer += pending;
        pending = "";
        const at =
          "bytes" in want
            ? collecting.buffer.length >= want.bytes
              ? want.bytes
              : -1
            : collecting.buffer.indexOf(want.until);
        if (at < 0) return;
        const body = collecting.buffer.slice(0, at);
        pending = collecting.buffer.slice("bytes" in want ? at : at + want.until.length);
        const { answer } = collecting;
        collecting = null;
        io.send(answer.onBytes ? answer.onBytes(body) : "");
        continue;
      }
      const end = pending.indexOf("\r\n");
      if (end < 0) return;
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      const result = scripted.line(line, connection);
      const answer = typeof result === "string" ? { reply: result } : result;
      io.send(answer.reply);
      if (answer.collect) collecting = { answer, buffer: "" };
      if (answer.close) return io.end();
      if (/^STARTTLS$/i.test(line) && answer.reply.startsWith("220")) return io.upgrade();
    }
  };
}

export async function hostFake(make: () => ScriptedServer, options: FakeHostOptions): Promise<FakeHost> {
  const cert = options.cert ?? "mail";
  const secure = { key: certFile(`${cert}.key`), cert: certFile(`${cert}.pem`) };
  const received: Received[] = [];
  const open = new Set<Socket>();

  const serve = (raw: Socket) => {
    open.add(raw);
    raw.on("error", () => undefined).on("close", () => open.delete(raw));
    const scripted = make();
    const connection: ScriptedConnection = { server: options.server, writes: [], tls: false, closed: false };
    let socket: Socket = raw;
    const onData = (chunk: Buffer) => {
      const text = chunk.toString("latin1");
      received.push({ tls: connection.tls, text });
      connection.writes.push(text);
      feed(text);
    };
    const toTls = () => {
      raw.off("data", onData);
      const tls = new TLSSocket(raw, { isServer: true, ...secure });
      tls.on("error", () => undefined);
      connection.tls = true;
      socket = tls;
      tls.on("data", onData);
    };
    const feed = engine(scripted, connection, {
      send: (text) => void (text && socket.write(Buffer.from(text, "latin1"))),
      upgrade: () => {
        if (options.afterStartTls) raw.write(Buffer.from(options.afterStartTls, "latin1"));
        toTls();
      },
      end: () => void socket.end(),
    });
    if (options.server === "imap") toTls();
    else raw.on("data", onData);
    // The greeting goes out once TLS is up (IMAP) or at once (SMTP).
    if (socket instanceof TLSSocket)
      socket.once("secure", () => socket.write(Buffer.from(scripted.greeting, "latin1")));
    else socket.write(Buffer.from(scripted.greeting, "latin1"));
  };

  const listener = createServer(serve);
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  return {
    port: (listener.address() as AddressInfo).port,
    received,
    all: () => received.map((chunk) => chunk.text).join(""),
    dropAll: () => {
      for (const socket of open) socket.destroy();
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of open) socket.destroy();
        listener.close(() => resolve());
      }),
  };
}
