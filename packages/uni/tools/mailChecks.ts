/**
 * The checks of the live mail probe (`mailProbe.ts`), apart from its command line so they can run against the fake servers.
 * Read-only by construction:
 * - IMAP: every folder is EXAMINEd, bodies are read with BODY.PEEK, no STORE, no APPEND; afterwards the seen flags of the
 *   newest mails are compared with before.
 * - SMTP: login, then MAIL FROM and RCPT TO with the student's own address, RSET and QUIT. This file imports the SMTP login
 *   and single commands only, never `smtpSubmit.ts`, so it has no way to send DATA.
 * Every line it reports is value-free: counts, kinds, sizes in buckets, MIME types, reply codes, address domains. Never a
 * subject, a name, an address's local part or a line of a mail.
 */
import type { Clock } from "@studium-autopilot/core";
// Module by module, never the package index: that would bring createImapMailbox and with it the code that sends.
import { MAIL_FOLDERS, MAIL_LIMITS, THROTTLE } from "../src/config";
import { createThrottle, type Sleep } from "../src/http/throttle";
import { attemptWithPolicy, type LoginAttempt, type LoginStateStore } from "../src/login/attempt";
import type { Credentials } from "../src/login/types";
import { openImap, type ImapConnection } from "../src/mail/imapConnection";
import { folderList, resolveFolders } from "../src/mail/imapFolders";
import { listPage, recentSenders } from "../src/mail/imapLists";
import { readMessage } from "../src/mail/imapRead";
import { readConversation, readPreviews } from "../src/mail/imapThreads";
import { closeSmtp, openSmtp, smtpCommand, type SmtpReply } from "../src/mail/smtp";
import type { MailListPage, MailResult, MailSockets } from "../src/mail/types";

export interface ProbeDeps {
  sockets: MailSockets;
  credentials: Credentials;
  store: LoginStateStore;
  clock: Clock;
  sleep: Sleep;
  report(line: string): void;
}

/** After the login: what later features would build on. */
const CAPABILITIES = [
  "IDLE",
  "MOVE",
  "UIDPLUS",
  "SPECIAL-USE",
  "CONDSTORE",
  "QRESYNC",
  "ESEARCH",
  "LITERAL+",
  "NAMESPACE",
];

function attemptText(attempt: LoginAttempt): string {
  if (attempt.kind === "refused") return `refused-${attempt.reason}`;
  const outcome = attempt.outcome;
  if (outcome.kind === "unclear") return `unclear (${outcome.trace})`;
  if (outcome.kind === "unavailable")
    return `unavailable (${outcome.error ?? outcome.status ?? "-"}; ${outcome.trace})`;
  return outcome.kind === "interactive" ? `interactive-${outcome.reason}` : outcome.kind;
}

function sizeBucket(bytes: number): string {
  for (const [limit, label] of [
    [10_000, "<10k"],
    [100_000, "<100k"],
    [1_000_000, "<1M"],
    [10_000_000, "<10M"],
  ] as const)
    if (bytes < limit) return label;
  return ">=10M";
}

const yes = (value: boolean): string => (value ? "yes" : "no");
const reply = (answer: SmtpReply): string =>
  answer.enhanced ? `${answer.code} ${answer.enhanced}` : String(answer.code);
const domainOf = (address: string): string => address.slice(address.lastIndexOf("@") + 1).toLowerCase();

/** Logs in over IMAP and reads without changing anything; the first sender address for the SMTP check, or null. */
export async function probeImap(deps: ProbeDeps): Promise<string | null> {
  const throttle = createThrottle(THROTTLE.mail, { clock: deps.clock, sleep: deps.sleep });
  let connection: ImapConnection | null = null;
  const attempt = await attemptWithPolicy(
    { service: "mail", store: deps.store, clock: deps.clock, trigger: "user" },
    async () => {
      const opened = await openImap({
        sockets: deps.sockets,
        credentials: deps.credentials,
        clock: deps.clock,
        throttle,
      });
      connection = opened.connection;
      return opened.outcome;
    },
  );
  deps.report(`imap login: ${attemptText(attempt)}`);
  const open = connection as ImapConnection | null;
  if (!open) return null;
  try {
    deps.report(
      `imap capabilities: ${open.capabilities.size} words; ${CAPABILITIES.map((word) => `${word} ${yes(open.capabilities.has(word))}`).join(", ")}`,
    );
    const folders = await resolveFolders(open);
    const origin = (folder: "sent" | "drafts") =>
      folders[folder] === MAIL_FOLDERS[folder] ? "configured name" : "special-use";
    deps.report(`folders: sent by ${origin("sent")}, drafts by ${origin("drafts")}`);
    // Roles and a count: the names of a student's own folders are theirs.
    const kinds = folderList(folders).map((entry) => (entry.folder.startsWith("box:") ? "own" : entry.folder));
    deps.report(
      `folder list: ${kinds.filter((kind) => kind !== "own").join(", ")}, own ${kinds.filter((kind) => kind === "own").length}`,
    );

    const before = await listPage(open, folders, "inbox", { before: null, count: 5, readOnly: true });
    if (before.kind !== "ok") {
      deps.report(`inbox: ${before.kind}${before.kind === "unknown" ? ` (${before.signature})` : ""}`);
      return null;
    }
    deps.report(
      `inbox: total ${before.value.total}, unseen ${before.value.unseen ?? "-"}, page ${before.value.mails.length}, older ${yes(before.value.older !== null)}`,
    );
    before.value.mails.forEach((mail, index) => {
      deps.report(
        `  newest #${index + 1}: from ${yes(mail.from !== null)}, to ${mail.to.length}, subject ${mail.subject.length} chars, ` +
          `attachments ${yes(mail.hasAttachments)}, size ${sizeBucket(mail.size)}, seen ${yes(mail.seen)}`,
      );
    });

    const previews = await readPreviews(open, folders, before.value.mails, { readOnly: true });
    deps.report(
      previews.kind === "ok"
        ? `previews: ${before.value.mails.map((mail) => previews.value.get(mail.uid)?.length ?? "-").join(", ")} chars`
        : `previews: ${previews.kind}`,
    );

    const newest = before.value.mails[0];
    if (newest) {
      const message = await readMessage(open, folders, "inbox", newest.uid, {
        markSeen: false,
        bodyMaxBytes: MAIL_LIMITS.bodyMaxBytes,
      });
      if (message.kind === "ok") {
        const kinds = new Map<string, number>();
        for (const block of message.value.blocks) kinds.set(block.kind, (kinds.get(block.kind) ?? 0) + 1);
        const types =
          [...new Set(message.value.attachments.map((attachment) => attachment.mimeType))].join(", ") || "-";
        deps.report(
          `open newest (read-only): source ${message.value.source}, blocks ${[...kinds].map(([kind, count]) => `${kind} ${count}`).join(", ") || "none"}, ` +
            `text ${message.value.text.length} chars, truncated ${yes(message.value.truncated === true)}, ` +
            `attachments ${message.value.attachments.length} (${types}), cc ${message.value.cc.length}, references ${message.value.references.length}`,
        );
        const thread = await readConversation(open, folders, message.value, { readOnly: true });
        deps.report(`conversation: ${thread.kind === "ok" ? `${thread.value.length} other mails` : thread.kind}`);
      } else deps.report(`open newest: ${message.kind}${message.kind === "unknown" ? ` (${message.signature})` : ""}`);
      const after = await listPage(open, folders, "inbox", { before: null, count: 5, readOnly: true });
      const seen = (page: MailResult<MailListPage>) =>
        page.kind === "ok" ? page.value.mails.map((mail) => `${mail.uid}:${mail.seen}`).join(",") : page.kind;
      deps.report(`seen flags unchanged: ${yes(seen(before) === seen(after))}`);
    }

    const senders = await recentSenders(open, folders, 20);
    if (senders.kind !== "ok") {
      deps.report(`sender addresses: ${senders.kind}`);
      return null;
    }
    const domains = [...new Set(senders.value.map((sender) => domainOf(sender.address)))];
    deps.report(`sender addresses: ${senders.value.length}, domains ${domains.join(", ") || "-"}`);
    return senders.value[0]?.address ?? null;
  } catch (error) {
    const signature =
      error instanceof Error && "signature" in error
        ? String(error.signature)
        : error instanceof Error
          ? error.name
          : "error";
    deps.report(`imap stopped: ${signature}`);
    return null;
  } finally {
    await open.logout();
    deps.report("imap logout");
  }
}

/** Logs in over SMTP and asks whether the server would take a mail from and to `sender`; then RSET and QUIT, never DATA. */
export async function probeSubmission(deps: ProbeDeps, sender: string | null): Promise<void> {
  let session: Awaited<ReturnType<typeof openSmtp>>["session"] = null;
  const attempt = await attemptWithPolicy(
    { service: "mail", store: deps.store, clock: deps.clock, trigger: "user" },
    async () => {
      const opened = await openSmtp({ sockets: deps.sockets, credentials: deps.credentials });
      session = opened.session;
      return opened.outcome;
    },
  );
  deps.report(`smtp login: ${attemptText(attempt)}`);
  const open = session as Awaited<ReturnType<typeof openSmtp>>["session"];
  if (!open) return;
  try {
    deps.report(`smtp extensions: ${[...open.extensions].sort().join(" ")}; size limit ${open.sizeLimit ?? "-"}`);
    if (!sender) {
      deps.report("smtp envelope: skipped, no sender address");
      return;
    }
    const size = open.extensions.has("SIZE") ? " SIZE=1000" : "";
    deps.report(`MAIL FROM (own address): ${reply(await smtpCommand(open, `MAIL FROM:<${sender}>${size}`))}`);
    deps.report(`RCPT TO (own address): ${reply(await smtpCommand(open, `RCPT TO:<${sender}>`))}`);
    deps.report(`RSET: ${reply(await smtpCommand(open, "RSET"))}`);
  } catch (error) {
    deps.report(`smtp stopped: ${error instanceof Error ? error.name : "error"}`);
  } finally {
    await closeSmtp(open);
    deps.report("smtp quit");
  }
}
