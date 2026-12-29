/**
 * Test support: a small IMAP server (folders of prepared mails, AUTHENTICATE PLAIN, LIST, STATUS, SELECT/EXAMINE, UID SEARCH
 * with words and literals, FETCH, STORE, MOVE, COPY, UID EXPUNGE, APPEND) and a small SMTP submission server (EHLO, STARTTLS, AUTH PLAIN, MAIL, RCPT, DATA) behind
 * `scriptedMailSockets`. `intercept` answers a line before the server does (a BYE, an unknown answer). Not part of the
 * package API.
 */
import { base64Decode, bytesToByteString } from "./bytes";
import { matchesSearch } from "./fakeSearch";
import type { Answer, ScriptedConnection, ScriptedServer } from "./testing";

export interface FakeMail {
  uid: number;
  flags: string[];
  /** INTERNALDATE as IMAP writes it. */
  date: string;
  /** ENVELOPE and BODYSTRUCTURE in IMAP syntax. */
  envelope: string;
  bodystructure: string;
  /** Body sections by part number ("1", "2"); "HEADER" for the header lines a "HEADER.FIELDS (…)" asks for. */
  parts: Record<string, string>;
  size?: number;
}

export interface FakeImapOptions {
  username: string;
  password: string;
  folders: Record<string, FakeMail[]>;
  /** LIST attributes per folder ("\\Sent"); default "\\HasNoChildren". */
  attributes?: Record<string, string>;
  /** Answers a line (tag included) before the server; null lets the server answer. */
  intercept?: (line: string, tag: string) => string | Answer | null;
  capabilities?: string;
  /** What the server can do after the login (default Cyrus' MOVE and UIDPLUS); it refuses the commands it doesn't name. */
  loggedInCapabilities?: string;
  /** Name them in the login's answer (default), or only when asked with CAPABILITY. */
  tellCapabilities?: boolean;
  /** UIDVALIDITY per folder, default 7; a folder made anew gets another one. */
  generations?: Record<string, number>;
}

export const IMAP_CAPABILITIES = "IMAP4rev1 LITERAL+ ID ENABLE AUTH=PLAIN AUTH=LOGIN SASL-IR";

export const LOGGED_IN_CAPABILITIES = "IMAP4rev1 LITERAL+ IDLE MOVE UIDPLUS";

const literal = (text: string): string => `{${text.length}}\r\n${text}`;

/** A small IMAP server over `options.folders`; UIDs and flags change as the client stores and appends. */
export function fakeImapServer(options: FakeImapOptions): () => ScriptedServer {
  return () => {
    let selected: { name: string; readOnly: boolean } | null = null;
    let authenticated = false;
    /** A search command up to its next literal, whose bytes are put in as a quoted string. */
    let partial = "";
    const loggedIn = options.loggedInCapabilities ?? LOGGED_IN_CAPABILITIES;
    const can = (word: string) => loggedIn.split(" ").includes(word);
    const generation = (name: string) => options.generations?.[name] ?? 7;
    const nextUid = (folder: FakeMail[]) => Math.max(0, ...folder.map((mail) => mail.uid)) + 1;
    /** Highest UID a folder ever gave: a UID is never used twice, also after its mail left. */
    const used = new Map<string, number>();
    /** Copies mails of the selected folder; their COPYUID code, "" when none is there, null without the target. */
    const copy = (set: string, target: string): string | null => {
      const folder = options.folders[target];
      if (!folder) return null;
      const chosen = mails().filter((entry) => inSet(entry.uid, set));
      const places = chosen.map((mail) => {
        const at = Math.max(nextUid(folder), (used.get(target) ?? 0) + 1);
        used.set(target, at);
        folder.push({ ...mail, flags: [...mail.flags], uid: at });
        return at;
      });
      return can("UIDPLUS") && chosen.length
        ? `[COPYUID ${generation(target)} ${chosen.map((mail) => mail.uid).join(",")} ${places.join(",")}] `
        : "";
    };
    const erase = (uid: number): string => {
      const at = mails().findIndex((entry) => entry.uid === uid);
      if (at < 0) return "";
      used.set(selected?.name ?? "", Math.max(used.get(selected?.name ?? "") ?? 0, uid));
      mails().splice(at, 1);
      return `* ${at + 1} EXPUNGE\r\n`;
    };
    const mails = () => (selected ? (options.folders[selected.name] ?? []) : []);
    const fetchItems = (mail: FakeMail, sequence: number, items: string): string => {
      const out = [`UID ${mail.uid}`];
      if (/\bFLAGS\b/.test(items)) out.push(`FLAGS (${mail.flags.join(" ")})`);
      if (/INTERNALDATE/.test(items)) out.push(`INTERNALDATE "${mail.date}"`);
      if (/RFC822\.SIZE/.test(items)) out.push(`RFC822.SIZE ${mail.size ?? 1000}`);
      if (/ENVELOPE/.test(items)) out.push(`ENVELOPE ${mail.envelope}`);
      if (/BODYSTRUCTURE/.test(items)) out.push(`BODYSTRUCTURE ${mail.bodystructure}`);
      for (const match of items.matchAll(/BODY\.PEEK\[([^\]]*)\](?:<(\d+)\.(\d+)>)?/g)) {
        const section = match[1] ?? "";
        const content = mail.parts[section.startsWith("HEADER.FIELDS") ? "HEADER" : section];
        const sliced =
          content === undefined
            ? null
            : match[2] !== undefined
              ? content.slice(Number(match[2]), Number(match[2]) + Number(match[3]))
              : content;
        out.push(
          `BODY[${section}]${match[2] !== undefined ? `<${match[2]}>` : ""} ${sliced === null ? "NIL" : literal(sliced)}`,
        );
      }
      return `* ${sequence} FETCH (${out.join(" ")})\r\n`;
    };
    const inSet = (uid: number, set: string): boolean =>
      set.split(",").some((range) => {
        const [from = "", to = from] = range.split(":");
        return uid >= Number(from) && uid <= (to === "*" ? Infinity : Number(to));
      });
    return {
      greeting: `* OK [CAPABILITY ${options.capabilities ?? IMAP_CAPABILITIES}] fake server ready\r\n`,
      line(received) {
        const wanted = /\{(\d+)\}$/.exec(received);
        if (wanted && (partial || / UID SEARCH /i.test(received))) {
          partial += received.slice(0, wanted.index);
          return {
            reply: "+ go ahead\r\n",
            collect: { bytes: Number(wanted[1]) },
            onBytes: (bytes) => {
              partial += `"${bytes.replace(/["\\]/g, "\\$&")}"`;
              return "";
            },
          };
        }
        const line = partial + received;
        partial = "";
        const [tag = "", ...rest] = line.split(" ");
        const command = rest.join(" ");
        const intercepted = options.intercept?.(line, tag);
        if (intercepted) return intercepted;
        const ok = (text = "done") => `${tag} OK ${text}\r\n`;
        const auth = /^AUTHENTICATE PLAIN (\S+)$/i.exec(command);
        if (auth) {
          const [, user, password] = bytesToByteString(base64Decode(auth[1] ?? "")).split("\u0000");
          authenticated = user === options.username && password === options.password;
          return authenticated
            ? ok(options.tellCapabilities === false ? "Success" : `[CAPABILITY ${loggedIn}] Success`)
            : `${tag} NO authentication failure\r\n`;
        }
        if (/^LOGOUT$/i.test(command)) return { reply: `* BYE logging out\r\n${ok()}`, close: true };
        if (/^(NOOP|CAPABILITY)$/i.test(command))
          return command === "CAPABILITY"
            ? `* CAPABILITY ${authenticated ? loggedIn : (options.capabilities ?? IMAP_CAPABILITIES)}\r\n${ok()}`
            : ok();
        if (!authenticated) return `${tag} BAD not authenticated\r\n`;
        if (/^LIST /i.test(command)) {
          const lines = Object.keys(options.folders).map(
            (name) => `* LIST (${options.attributes?.[name] ?? "\\HasNoChildren"}) "/" "${name}"\r\n`,
          );
          return lines.join("") + ok();
        }
        const select = /^(SELECT|EXAMINE) "([^"]+)"$/i.exec(command);
        if (select) {
          const name = select[2] ?? "";
          if (!options.folders[name]) {
            selected = null;
            return `${tag} NO [NONEXISTENT] no such mailbox\r\n`;
          }
          selected = { name, readOnly: (select[1] ?? "").toUpperCase() === "EXAMINE" };
          return `* ${mails().length} EXISTS\r\n* OK [UIDVALIDITY ${generation(name)}] ok\r\n${ok(selected.readOnly ? "[READ-ONLY] done" : "[READ-WRITE] done")}`;
        }
        const status = /^STATUS "([^"]+)" \(UNSEEN\)$/i.exec(command);
        if (status) {
          const folder = options.folders[status[1] ?? ""];
          if (!folder) return `${tag} NO [NONEXISTENT] no such mailbox\r\n`;
          const unseen = folder.filter((mail) => !mail.flags.includes("\\Seen")).length;
          return `* STATUS "${status[1]}" (UNSEEN ${unseen})\r\n${ok()}`;
        }
        const search = /^UID SEARCH (.+)$/i.exec(command);
        if (search) {
          const uids = mails()
            .filter((mail) => matchesSearch(mail, search[1] ?? "", inSet))
            .map((mail) => mail.uid);
          return `* SEARCH${uids.map((uid) => ` ${uid}`).join("")}\r\n${ok()}`;
        }
        const fetch = /^(UID )?FETCH (\S+) \((.+)\)$/i.exec(command);
        if (fetch) {
          const byUid = !!fetch[1];
          const lines = mails()
            .map((mail, index) => ({ mail, sequence: index + 1 }))
            .filter(({ mail, sequence }) => inSet(byUid ? mail.uid : sequence, fetch[2] ?? ""))
            .map(({ mail, sequence }) => fetchItems(mail, sequence, fetch[3] ?? ""));
          return lines.join("") + ok();
        }
        const store = /^UID STORE ([\d,:]+) ([+-])FLAGS\.SILENT \(([\\$]\w+)\)$/i.exec(command);
        if (store) {
          if (selected?.readOnly) return `${tag} NO read-only\r\n`;
          const flag = store[3] ?? "";
          for (const mail of mails().filter((entry) => inSet(entry.uid, store[1] ?? "")))
            mail.flags = [...mail.flags.filter((set) => set !== flag), ...(store[2] === "+" ? [flag] : [])];
          return ok();
        }
        const transfer = /^UID (MOVE|COPY) ([\d,:]+) "([^"]+)"$/i.exec(command);
        if (transfer) {
          const moves = (transfer[1] ?? "").toUpperCase() === "MOVE";
          if (moves && !can("MOVE")) return `${tag} BAD unknown command\r\n`;
          if (moves && selected?.readOnly) return `${tag} NO read-only\r\n`;
          const set = transfer[2] ?? "";
          const uids = mails().flatMap((mail) => (inSet(mail.uid, set) ? [mail.uid] : []));
          const code = copy(set, transfer[3] ?? "");
          if (code === null) return `${tag} NO [TRYCREATE] no such mailbox\r\n`;
          // As RFC 6851 has it: a MOVE's COPYUID comes untagged, before the EXPUNGE.
          return moves ? `${code ? `* OK ${code}moved\r\n` : ""}${uids.map(erase).join("")}${ok()}` : ok(`${code}done`);
        }
        const expunge = /^UID EXPUNGE ([\d,:]+)$/i.exec(command);
        if (expunge && can("UIDPLUS")) {
          if (selected?.readOnly) return `${tag} NO read-only\r\n`;
          const gone = mails().filter((mail) => inSet(mail.uid, expunge[1] ?? "") && mail.flags.includes("\\Deleted"));
          return gone.map((mail) => erase(mail.uid)).join("") + ok();
        }
        const append = /^APPEND "([^"]+)" \(([^)]*)\) \{(\d+)\}$/i.exec(command);
        if (append) {
          const folder = options.folders[append[1] ?? ""];
          if (!folder) return `${tag} NO [TRYCREATE] no such mailbox\r\n`;
          return {
            reply: "+ go ahead\r\n",
            collect: { bytes: Number(append[3]) + 2 },
            onBytes: (bytes) => {
              const uid = nextUid(folder);
              folder.push({
                uid,
                flags: (append[2] ?? "").split(" ").filter(Boolean),
                date: "11-Nov-2026 10:00:00 +0100",
                envelope: "NIL",
                bodystructure: "NIL",
                parts: { "": bytes.slice(0, -2) },
              });
              return ok(`[APPENDUID 7 ${uid}] done`);
            },
          };
        }
        return `${tag} BAD unknown command\r\n`;
      },
    };
  };
}

export interface FakeSmtpOptions {
  username: string;
  password: string;
  /** Recipients the server refuses with 550. */
  refuse?: string[];
  /** Offer STARTTLS in the first EHLO (default true). */
  starttls?: boolean;
  /** Answers a line before the server; null lets the server answer. */
  intercept?: (line: string, connection: ScriptedConnection) => string | Answer | null;
  /** Mails accepted after DATA, as received (dot-stuffed). */
  received?: string[];
}

export function fakeSmtpServer(options: FakeSmtpOptions): () => ScriptedServer {
  return () => ({
    greeting: "220 smtp.example.org ESMTP\r\n",
    line(line, connection) {
      const intercepted = options.intercept?.(line, connection);
      if (intercepted) return intercepted;
      if (/^EHLO /i.test(line)) {
        if (!connection.tls)
          return `250-smtp.example.org\r\n250-PIPELINING\r\n${options.starttls === false ? "" : "250-STARTTLS\r\n"}250 8BITMIME\r\n`;
        return "250-smtp.example.org\r\n250-PIPELINING\r\n250-SIZE 62914560\r\n250-AUTH PLAIN LOGIN\r\n250-ENHANCEDSTATUSCODES\r\n250 8BITMIME\r\n";
      }
      if (/^STARTTLS$/i.test(line)) return "220 2.0.0 Ready to start TLS\r\n";
      const auth = /^AUTH PLAIN (\S+)$/i.exec(line);
      if (auth) {
        if (!connection.tls) return "530 5.7.0 Must issue a STARTTLS command first\r\n";
        const [, user, password] = bytesToByteString(base64Decode(auth[1] ?? "")).split("\u0000");
        return user === options.username && password === options.password
          ? "235 2.7.0 Authentication successful\r\n"
          : "535 5.7.8 Error: authentication failed: authentication failure\r\n";
      }
      if (/^MAIL FROM:/i.test(line)) return "250 2.1.0 Ok\r\n";
      const rcpt = /^RCPT TO:<([^>]*)>$/i.exec(line);
      if (rcpt)
        return options.refuse?.includes(rcpt[1] ?? "")
          ? "550 5.1.1 Recipient address rejected\r\n"
          : "250 2.1.5 Ok\r\n";
      if (/^DATA$/i.test(line)) {
        return {
          reply: "354 End data with <CR><LF>.<CR><LF>\r\n",
          collect: { until: "\r\n.\r\n" },
          onBytes: (bytes) => {
            options.received?.push(`${bytes}\r\n`);
            return "250 2.0.0 Ok: queued\r\n";
          },
        };
      }
      if (/^RSET$/i.test(line)) return "250 2.0.0 Ok\r\n";
      if (/^QUIT$/i.test(line)) return { reply: "221 2.0.0 Bye\r\n", close: true };
      return "502 5.5.2 Error: command not recognized\r\n";
    },
  });
}
