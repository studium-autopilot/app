/**
 * The Postfach's two connections, made by the main process only (AGENTS.md rule 10, docs/desktop.md › Mail): IMAP to
 * `mailserv.uni-tuebingen.de:993` with TLS from the first byte, SMTP to `smtpserv.uni-tuebingen.de:587`, plain until STARTTLS.
 * Host and port come from packages/uni's `MAIL_SERVERS` and nothing else; the renderer only names the server. The certificate is
 * checked by Node for that host name (`rejectUnauthorized` on, the host as `servername`) against the Mozilla root certificates
 * bundled with Node in Electron's main process, not Windows' certificate store: a root the student, an employer or a TLS
 * inspection tool added to Windows is not trusted. A connection that isn't `authorized` after the handshake is dropped before a
 * byte goes either way.
 */
import type { Socket } from "node:net";
import { connect as connectTls, type TLSSocket } from "node:tls";
import { MAIL_SERVERS, UniError, type MailServer } from "@studium-autopilot/uni";

const CONNECT_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 60_000;

export interface MailNet {
  /** A TCP connection to the host and port: `net.connect` in the app; tests point it at a local fake server. */
  dial(host: string, port: number): Socket;
  /** Trust anchors in place of Node's bundled roots: only tests pass their test CA. */
  testCa?: string;
}

/** What arrives on a connection, as it arrives. */
export interface WireEvents {
  data(chunk: Uint8Array): void;
  end(): void;
  failed(error: UniError): void;
}

/** One connection to one of the two servers. */
export interface Wire {
  readonly server: MailServer;
  readonly host: string;
  secure(): boolean;
  write(bytes: Uint8Array): Promise<void>;
  /** SMTP's STARTTLS upgrade of the same TCP connection, with the same certificate check. */
  startTls(): Promise<void>;
  destroy(): void;
}

/**
 * Ends when `event` comes; fails at once when the connection ends or closes first (a server that hangs up during the handshake),
 * else after the time limit. Its listeners go when it settles, so none is left on the socket for later.
 */
function settled(socket: Socket, event: "connect" | "secureConnect", host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error: UniError | null) => {
      clearTimeout(timer);
      socket.off(event, onEvent).off("error", onFailure).off("end", onFailure).off("close", onFailure);
      if (!error) return resolve();
      // What the socket reports while it goes down must not end the process.
      socket.on("error", () => undefined);
      socket.destroy();
      reject(error);
    };
    const onEvent = () => done(null);
    const onFailure = () => done(new UniError("network", { host }));
    const timer = setTimeout(() => done(new UniError("timeout", { host })), CONNECT_TIMEOUT_MS);
    socket.once(event, onEvent).once("error", onFailure).once("end", onFailure).once("close", onFailure);
  });
}

/** TLS over the TCP connection, the certificate checked for `host`; nothing is written before the handshake ends. */
async function secured(net: MailNet, socket: Socket, host: string): Promise<TLSSocket> {
  const tls = connectTls({
    socket,
    host,
    servername: host,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
    ...(net.testCa === undefined ? {} : { ca: net.testCa }),
  });
  await settled(tls, "secureConnect", host);
  if (!tls.authorized) {
    tls.destroy();
    throw new UniError("network", { host });
  }
  return tls;
}

/** Opens the connection to `server`'s fixed host and port; the IMAP one is TLS before it is returned. */
export async function connectWire(net: MailNet, server: MailServer, events: WireEvents): Promise<Wire> {
  const { host, port, tls } = MAIL_SERVERS[server];
  const plain = net.dial(host, port);
  await settled(plain, "connect", host);
  // From here on the TLS socket reports errors; one on the plain socket under it must not end the process.
  plain.on("error", () => undefined);
  let socket: Socket = plain;
  try {
    if (tls === "implicit") socket = await secured(net, plain, host);
  } catch (error) {
    plain.destroy();
    throw error;
  }

  const onData = (chunk: Buffer) => events.data(new Uint8Array(chunk));
  const onEnd = () => events.end();
  const onError = () => events.failed(new UniError("network", { host }));
  const attach = (target: Socket) => target.on("data", onData).on("end", onEnd).on("close", onEnd).on("error", onError);
  const detach = (target: Socket) =>
    target.off("data", onData).off("end", onEnd).off("close", onEnd).off("error", onError);
  attach(socket);

  return {
    server,
    host,
    secure: () => socket !== plain,
    write: (bytes) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => (socket.destroy(), reject(new UniError("timeout", { host }))), WRITE_TIMEOUT_MS);
        socket.write(bytes, (error) => {
          clearTimeout(timer);
          if (error) reject(new UniError("network", { host }));
          else resolve();
        });
      }),
    async startTls() {
      if (tls !== "starttls" || socket !== plain) throw new UniError("protocol", { host });
      detach(plain);
      try {
        socket = await secured(net, plain, host);
      } catch (error) {
        plain.destroy();
        throw error;
      }
      attach(socket);
    },
    destroy: () => socket.destroy(),
  };
}
