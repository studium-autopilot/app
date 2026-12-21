/**
 * `MailSockets` on Node's net and tls, for the live mail probe on a server, never the app (the app has its native module).
 * Hosts and ports come from `MAIL_SERVERS` and nothing else; certificates are verified for that host name (Node's default,
 * never turned off). IMAP is TLS from the first byte; SMTP starts plain and `startTls` upgrades the same TCP connection,
 * refusing when plain-text bytes are still unread, since those would otherwise read as if they came over TLS.
 */
import { connect as connectTcp, type Socket } from "node:net";
import { connect as connectTls } from "node:tls";
import { MAIL_SERVERS } from "../src/config";
import { UniError } from "../src/errors";
import type { MailServer, MailSocket, MailSockets } from "../src/mail/types";

const CONNECT_TIMEOUT_MS = 30_000;

/** Reading and writing on one Node socket; `swap` moves to the TLS socket that wraps it. */
function channel(first: Socket, host: string) {
  let socket = first;
  const chunks: Uint8Array[] = [];
  let ended = false;
  let failure: UniError | null = null;
  let waiting: { resolve: () => void } | null = null;
  const wake = (): void => {
    const current = waiting;
    waiting = null;
    current?.resolve();
  };
  const onData = (chunk: Buffer): void => {
    chunks.push(new Uint8Array(chunk));
    wake();
  };
  const onEnd = (): void => {
    ended = true;
    wake();
  };
  const onError = (): void => {
    failure = new UniError("network", { host });
    wake();
  };
  const attach = (next: Socket): void => {
    next.on("data", onData).on("end", onEnd).on("close", onEnd).on("error", onError);
  };
  const detach = (previous: Socket): void => {
    // The TLS socket reports errors from now on; an unhandled one on the plain socket would end the process.
    previous
      .off("data", onData)
      .off("end", onEnd)
      .off("close", onEnd)
      .off("error", onError)
      .on("error", () => undefined);
  };
  attach(socket);

  const mailSocket: MailSocket = {
    async write(bytes) {
      if (failure) throw failure;
      if (ended) throw new UniError("network", { host });
      await new Promise<void>((resolve, reject) => {
        socket.write(bytes, (error) => (error ? reject(new UniError("network", { host })) : resolve()));
      });
    },
    async read(timeoutMs) {
      for (;;) {
        const chunk = chunks.shift();
        if (chunk) return chunk;
        if (failure) throw failure;
        if (ended) return null;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            waiting = null;
            reject(new UniError("timeout", { host }));
          }, timeoutMs);
          waiting = { resolve: () => (clearTimeout(timer), resolve()) };
        });
      }
    },
    async startTls() {
      if (chunks.length) throw new UniError("protocol", { host });
      detach(socket);
      const secure = connectTls({ socket, servername: host });
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new UniError("timeout", { host })), CONNECT_TIMEOUT_MS);
        secure.once("secureConnect", () => (clearTimeout(timer), resolve()));
        secure.once("error", () => (clearTimeout(timer), reject(new UniError("network", { host }))));
      });
      socket = secure;
      attach(secure);
    },
    async close() {
      ended = true;
      socket.destroy();
    },
  };
  return mailSocket;
}

function opened(socket: Socket, event: "connect" | "secureConnect", host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => (socket.destroy(), reject(new UniError("timeout", { host }))), CONNECT_TIMEOUT_MS);
    socket.once(event, () => (clearTimeout(timer), resolve()));
    socket.once("error", () => (clearTimeout(timer), reject(new UniError("network", { host }))));
  });
}

export function createNodeMailSockets(): MailSockets {
  return {
    async open(server: MailServer) {
      const { host, port, tls } = MAIL_SERVERS[server];
      if (tls === "implicit") {
        const socket = connectTls({ host, port, servername: host });
        await opened(socket, "secureConnect", host);
        return channel(socket, host);
      }
      const socket = connectTcp({ host, port });
      await opened(socket, "connect", host);
      return channel(socket, host);
    },
  };
}
