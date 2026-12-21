/**
 * The only way from the renderer to the university's mail servers (docs/desktop.md › Mail): the renderer names a server ("imap"
 * or "smtp") and gets a number for the connection; the main process connects to that server's fixed host and port and keeps rule
 * 10 on each connection (`line.ts`). At most two connections per server at a time (the Postfach uses one of each), one the
 * renderer closed included while it still waits for a login's answer. Failures are
 * `UniError`s with the server's host and nothing the connection carried.
 */
import { MAIL_SERVERS, UniError, isUniError, type MailServer } from "@studium-autopilot/uni";
import { openLine, type LineDeps, type MailLine } from "./line";

const MAX_PER_SERVER = 2;

export interface MailGate {
  open(server: MailServer): Promise<number>;
  write(id: number, bytes: Uint8Array): Promise<void>;
  read(id: number, timeoutMs: number): Promise<Uint8Array | null>;
  startTls(id: number): Promise<void>;
  close(id: number): Promise<void>;
  /** The app quits: every connection goes. */
  closeAll(): void;
}

export function checkServer(value: unknown): MailServer {
  if (value !== "imap" && value !== "smtp") throw new TypeError("bad mail server");
  return value;
}

/** A failure as the bridge carries it: a `UniError`, never an error whose message could hold what a connection carried. */
async function guarded<T>(server: MailServer, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw isUniError(error) ? error : new UniError("network", { host: MAIL_SERVERS[server].host });
  }
}

export function createMailGate(deps: LineDeps): MailGate {
  const lines = new Map<number, { server: MailServer; line: MailLine }>();
  const opening = new Map<MailServer, number>();
  /** Lines the renderer closed that are still up (waiting for a login's answer): they count until they are down. */
  const closing = new Map<MailServer, number>();
  let nextId = 1;

  const lineOf = (id: number) => {
    const entry = lines.get(id);
    if (!entry) throw new UniError("network", { host: "" });
    return entry;
  };
  const inUse = (server: MailServer) =>
    [...lines.values()].filter((entry) => entry.server === server).length +
    (opening.get(server) ?? 0) +
    (closing.get(server) ?? 0);
  const letGo = (id: number) => {
    const entry = lines.get(id);
    if (!entry) return;
    lines.delete(id);
    closing.set(entry.server, (closing.get(entry.server) ?? 0) + 1);
    void entry.line.gone.then(() => closing.set(entry.server, (closing.get(entry.server) ?? 1) - 1));
    entry.line.close();
  };

  return {
    async open(value) {
      const server = checkServer(value);
      if (inUse(server) >= MAX_PER_SERVER) throw new UniError("network", { host: MAIL_SERVERS[server].host });
      opening.set(server, (opening.get(server) ?? 0) + 1);
      try {
        const line = await guarded(server, () => openLine(server, deps));
        const id = nextId++;
        lines.set(id, { server, line });
        return id;
      } finally {
        opening.set(server, (opening.get(server) ?? 1) - 1);
      }
    },
    async write(id, bytes) {
      const { server, line } = lineOf(id);
      await guarded(server, () => line.write(bytes));
    },
    async read(id, timeoutMs) {
      const { server, line } = lineOf(id);
      const chunk = await guarded(server, () => line.read(timeoutMs));
      // A plain Uint8Array crosses the bridge as one.
      return chunk === null ? null : new Uint8Array(chunk);
    },
    async startTls(id) {
      const { server, line } = lineOf(id);
      await guarded(server, () => line.startTls());
    },
    async close(id) {
      letGo(id);
    },
    closeAll() {
      for (const id of [...lines.keys()]) letGo(id);
    },
  };
}
