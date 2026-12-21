/**
 * Test support, imported only by tests and the probe's checks: scripted sockets that record every write (so tests can assert
 * where a password went), invented login and mails, and a mailbox on the fake servers of `fakeServers.ts`. Not part of the
 * package API.
 */
import { UniError } from "../errors";
import type { LoginStateStore } from "../login/attempt";
import { INITIAL_LOGIN_STATE, type LoginState, type Trigger } from "../login/policy";
import { byteStringToBytes, bytesToByteString } from "./bytes";
import {
  fakeImapServer,
  fakeSmtpServer,
  type FakeImapOptions,
  type FakeMail,
  type FakeSmtpOptions,
} from "./fakeServers";
import { createImapMailbox } from "./mailbox";
import type { MailServer, MailSocket, MailSockets } from "./types";

/** Invented login: a university-style username and a password the tests look for in every write. */
export const USER = "zxabc01";
export const PASSWORD = "Geheim!42";
/** 11 Nov 2026, 10:00 Berlin. */
export const START = Date.UTC(2026, 10, 11, 9, 0);
export const TEXT_STRUCTURE = '("text" "plain" ("charset" "utf-8") NIL NIL "quoted-printable" 60 3 NIL NIL NIL NIL)';

export function ok<T>(result: { kind: string; value?: T }): T {
  if (result.kind !== "ok") throw new Error(`not ok: ${JSON.stringify(result)}`);
  return result.value as T;
}

export function memoryStore(initial: LoginState = INITIAL_LOGIN_STATE): LoginStateStore & { value: LoginState } {
  const store = {
    value: initial,
    load: async () => store.value,
    save: async (next: LoginState) => void (store.value = next),
  };
  return store;
}

/** A plain-text mail from Erika Musterfrau to max@example.com; `from` replaces the sender (IMAP address syntax). */
export function fakeMail(uid: number, options: Partial<FakeMail> & { subject?: string; from?: string } = {}): FakeMail {
  const from = options.from ?? '("Erika Musterfrau" NIL "erika" "example.org")';
  return {
    uid,
    flags: options.flags ?? [],
    date: options.date ?? `${String(uid).padStart(2, "0")}-Nov-2026 09:00:00 +0100`,
    envelope:
      options.envelope ??
      `("Mon, 9 Nov 2026 09:00:00 +0100" "${options.subject ?? `Mail ${uid}`}" (${from}) (${from}) NIL ((NIL NIL "max" "example.com")) NIL NIL NIL "<m${uid}@example.org>")`,
    bodystructure: options.bodystructure ?? TEXT_STRUCTURE,
    parts: options.parts ?? {
      "1": "Hallo Max,\r\n\r\nGr=C3=BC=C3=9Fe\r\n",
      "HEADER.FIELDS (REFERENCES)": "References: <r1@example.org>\r\n\r\n",
    },
    ...(options.size !== undefined ? { size: options.size } : {}),
  };
}

export interface FakeMailboxOptions extends Partial<FakeImapOptions> {
  trigger?: Trigger;
  store?: ReturnType<typeof memoryStore>;
  sockets?: ScriptedSockets;
  /** What the device has stored; the fake servers expect `PASSWORD`. */
  password?: string;
  smtp?: Partial<FakeSmtpOptions>;
}

/** A mailbox on fake servers with a clock that the throttle's and the send's waits move forward. */
export function fakeMailbox(options: FakeMailboxOptions = {}) {
  const { trigger = "background", store: given, sockets: givenSockets, password = PASSWORD, smtp, ...server } = options;
  const time = { now: START };
  const folders = server.folders ?? {
    INBOX: [1, 2, 3, 4, 5].map((uid) => fakeMail(uid, { flags: uid < 3 ? ["\\Seen"] : [] })),
    "Mail/sent": [],
    "Mail/drafts": [],
  };
  const received: string[] = [];
  const sockets =
    givenSockets ??
    scriptedMailSockets({
      imap: fakeImapServer({ username: USER, password: PASSWORD, ...server, folders }),
      smtp: fakeSmtpServer({ username: USER, password: PASSWORD, received, ...smtp }),
    });
  const store = given ?? memoryStore();
  const mailbox = createImapMailbox({
    sockets,
    credentials: { username: USER, readPassword: async () => password },
    loginStore: store,
    clock: { now: () => time.now },
    trigger,
    random: () => 0.5,
    sleep: async (ms) => void (time.now += ms),
  });
  const writes = (kind: MailServer = "imap") =>
    sockets.connections.filter((connection) => connection.server === kind).flatMap((connection) => connection.writes);
  return { mailbox, sockets, store, time, folders, received, writes };
}

export interface ScriptedConnection {
  server: MailServer;
  /** Each write as a byte string. */
  writes: string[];
  tls: boolean;
  closed: boolean;
}

/** What a server does with one line: a reply, then optionally collect raw bytes (a literal, DATA) for `onBytes`. */
export interface Answer {
  reply: string;
  collect?: { bytes: number } | { until: string };
  onBytes?: (bytes: string) => string;
  close?: boolean;
}

export interface ScriptedServer {
  greeting: string;
  line(line: string, connection: ScriptedConnection): string | Answer;
}

export interface ScriptedSockets extends MailSockets {
  readonly connections: ScriptedConnection[];
  opened(server: MailServer): number;
  /** Makes the next `open` of `server` fail as the network would. */
  failNextOpen(server: MailServer): void;
}

export function scriptedMailSockets(servers: Partial<Record<MailServer, () => ScriptedServer>>): ScriptedSockets {
  const connections: ScriptedConnection[] = [];
  const failing = new Set<MailServer>();
  return {
    connections,
    opened: (server) => connections.filter((connection) => connection.server === server).length,
    failNextOpen: (server) => void failing.add(server),
    async open(server) {
      const make = servers[server];
      if (!make || failing.delete(server)) throw new UniError("network", { host: server });
      const scripted = make();
      const connection: ScriptedConnection = { server, writes: [], tls: false, closed: false };
      connections.push(connection);
      const queue: string[] = [scripted.greeting];
      let pending = "";
      let collecting: { answer: Answer; buffer: string } | null = null;
      let ended = false;
      const handle = (input: string): void => {
        pending += input;
        for (;;) {
          if (collecting) {
            const { answer } = collecting;
            const want = answer.collect;
            if (!want) break;
            collecting.buffer += pending;
            pending = "";
            const at =
              "bytes" in want
                ? collecting.buffer.length >= want.bytes
                  ? want.bytes
                  : -1
                : collecting.buffer.indexOf(want.until);
            if (at < 0) return;
            const end = "bytes" in want ? at : at + want.until.length;
            const body = collecting.buffer.slice(0, "bytes" in want ? at : at);
            pending = collecting.buffer.slice(end);
            collecting = null;
            queue.push(answer.onBytes ? answer.onBytes(body) : "");
            continue;
          }
          const lf = pending.indexOf("\r\n");
          if (lf < 0) return;
          const line = pending.slice(0, lf);
          pending = pending.slice(lf + 2);
          const result = scripted.line(line, connection);
          const answer = typeof result === "string" ? { reply: result } : result;
          queue.push(answer.reply);
          if (answer.close) ended = true;
          if (answer.collect) collecting = { answer, buffer: "" };
        }
      };
      const socket: MailSocket = {
        async write(bytes) {
          if (connection.closed || ended) throw new UniError("network", { host: server });
          const text = bytesToByteString(bytes);
          connection.writes.push(text);
          handle(text);
        },
        async read() {
          while (queue.length && !queue[0]) queue.shift();
          const next = queue.shift();
          if (next) return byteStringToBytes(next);
          if (ended || connection.closed) return null;
          throw new UniError("timeout", { host: server });
        },
        async startTls() {
          connection.tls = true;
        },
        async close() {
          connection.closed = true;
        },
      };
      return socket;
    },
  };
}

export * from "./fakeServers";
