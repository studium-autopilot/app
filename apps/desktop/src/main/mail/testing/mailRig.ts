/**
 * Test helper: the main process's mail gate behind the bridge as the app wires it (the IPC handlers of `ipc.ts`, the renderer's
 * `desktopMailSockets`, packages/uni's `createImapMailbox` above them), on local fake servers (`fakeMailServer.ts`) with the real
 * login rules (`uni/loginWatch.ts`) on a store in memory. Records the host and port the gate dialled (the dial goes to the local
 * fake instead), every byte the renderer read, and how often the stored login was read. Invented login only.
 */
import { connect } from "node:net";
import type { IpcMain } from "electron";
import {
  INITIAL_LOGIN_STATE,
  createImapMailbox,
  type LoginState,
  type MailSockets,
  type Mailbox,
} from "@studium-autopilot/uni";
import {
  fakeImapServer,
  fakeMail,
  fakeSmtpServer,
  memoryStore,
  type FakeImapOptions,
  type FakeSmtpOptions,
  type ScriptedServer,
} from "../../../../../../packages/uni/src/mail/testing";
import type { DesktopMail } from "../../../../../mobile/src/native/desktopBridge";
import { desktopMailSockets } from "../../../../../mobile/src/native/desktopMail";
import { CHANNELS } from "../../../channels";
import { registerIpc, type IpcDeps } from "../../ipc";
import { createLoginWatch } from "../../uni/loginWatch";
import { createMailGate, type MailGate } from "../gate";
import type { StoredLogin } from "../line";
import { TEST_CA, hostFake, type CertName, type FakeHost } from "./fakeMailServer";

export const USER = "zxabc01";
export const SECRET = "Sentinel-Mail-4711!";
export const PLACEHOLDER = "sa-stored-password-mailtest0123456789abcdef0123456789";
/** 11 Nov 2026, 10:00 Berlin. */
export const START = Date.UTC(2026, 10, 11, 9, 0);

export interface RigOptions {
  imap?: Partial<FakeImapOptions>;
  /** Wraps the IMAP fake's answers (after its own logic, unlike `intercept`). */
  wrapImap?: (inner: ScriptedServer) => ScriptedServer;
  smtp?: Partial<FakeSmtpOptions>;
  imapCert?: CertName;
  smtpCert?: CertName;
  afterStartTls?: string;
  /** What the vault holds; default the invented login. */
  stored?: StoredLogin | null;
  /** Trust anchors; default the test CA, undefined for Node's bundled roots. */
  ca?: string | undefined;
  state?: LoginState;
}

export interface MailRig {
  imap: FakeHost;
  smtp: FakeHost;
  dialled: string[];
  gate: MailGate;
  bridge: DesktopMail;
  sockets: MailSockets;
  /** A mailbox as the renderer makes it, with the placeholder as the stored password. */
  mailbox(): Mailbox;
  /** The main process's login state. */
  state(): LoginState;
  /** Everything the renderer read, as one string. */
  rendererRead(): string;
  storedReads(): number;
  /** The student saved a password (`rendererSecrets` starts the rules over). */
  passwordSaved(): Promise<void>;
  advance(ms: number): void;
  close(): Promise<void>;
}

export async function mailRig(options: RigOptions = {}): Promise<MailRig> {
  const received: string[] = [];
  const folders = { INBOX: [1, 2, 3].map((uid) => fakeMail(uid)), "Mail/sent": [], "Mail/drafts": [] };
  const makeImap = fakeImapServer({ username: USER, password: SECRET, folders, ...options.imap });
  const wrapImap = options.wrapImap;
  const imap = await hostFake(wrapImap ? () => wrapImap(makeImap()) : makeImap, {
    server: "imap",
    ...(options.imapCert !== undefined ? { cert: options.imapCert } : {}),
  });
  const smtp = await hostFake(fakeSmtpServer({ username: USER, password: SECRET, received, ...options.smtp }), {
    server: "smtp",
    ...(options.smtpCert !== undefined ? { cert: options.smtpCert } : {}),
    ...(options.afterStartTls !== undefined ? { afterStartTls: options.afterStartTls } : {}),
  });
  const local: Record<string, number> = {
    "mailserv.uni-tuebingen.de": imap.port,
    "smtpserv.uni-tuebingen.de": smtp.port,
  };
  const dialled: string[] = [];
  const net = {
    dial(host: string, port: number) {
      dialled.push(`${host}:${port}`);
      const to = local[host];
      if (to === undefined) throw new Error("dialled a host that isn't a mail server");
      return connect({ host: "127.0.0.1", port: to });
    },
    ...("ca" in options ? (options.ca === undefined ? {} : { testCa: options.ca }) : { testCa: TEST_CA }),
  };

  let now = START;
  const clock = { now: () => now };
  const store = memoryStore(options.state ?? INITIAL_LOGIN_STATE);
  const watch = createLoginWatch({ store, clock });
  const stored = options.stored === undefined ? { username: USER, password: SECRET } : options.stored;
  let storedReads = 0;
  const gate = createMailGate({
    net,
    placeholder: PLACEHOLDER,
    readStoredLogin: async () => (storedReads++, stored),
    claimStored: () => watch.mailClaim(),
  });

  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc = {
    handle: (channel: string, run: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(channel, run),
    on: () => undefined,
  };
  registerIpc(
    ipc as unknown as IpcMain,
    { info: { documentsFolder: "", attachmentsFolder: "" }, mail: gate } as unknown as IpcDeps,
  );
  const invoke = <T>(channel: string, ...args: unknown[]) =>
    Promise.resolve(handlers.get(channel)?.({ senderFrame: { url: "app://studium/" } }, ...args)) as Promise<T>;
  const bridge: DesktopMail = {
    open: (server) => invoke(CHANNELS.mailOpen, server),
    write: (id, bytes) => invoke(CHANNELS.mailWrite, id, bytes),
    read: (id, timeoutMs) => invoke(CHANNELS.mailRead, id, timeoutMs),
    startTls: (id) => invoke(CHANNELS.mailStartTls, id),
    close: (id) => invoke(CHANNELS.mailClose, id),
  };

  const read: string[] = [];
  const inner = desktopMailSockets(bridge);
  const sockets: MailSockets = {
    async open(server) {
      const socket = await inner.open(server);
      return {
        ...socket,
        async read(timeoutMs) {
          const bytes = await socket.read(timeoutMs);
          if (bytes) read.push(Buffer.from(bytes).toString("latin1"));
          return bytes;
        },
      };
    },
  };

  return {
    imap,
    smtp,
    dialled,
    gate,
    bridge,
    sockets,
    mailbox: () =>
      createImapMailbox({
        sockets,
        credentials: { username: USER, readPassword: async () => PLACEHOLDER },
        loginStore: memoryStore(),
        clock,
        sleep: async (ms) => void (now += ms),
        trigger: "user",
        random: () => 0.5,
      }),
    state: () => store.value,
    rendererRead: () => read.join(""),
    storedReads: () => storedReads,
    passwordSaved: () => watch.reset(),
    advance: (ms) => void (now += ms),
    async close() {
      gate.closeAll();
      await Promise.all([imap.close(), smtp.close()]);
    },
  };
}

/** The PLAIN credential as base64, for looking for it in what was sent or read. */
export const plainToken = (password: string, username = USER) =>
  Buffer.from(`\u0000${username}\u0000${password}`, "utf8").toString("base64");
