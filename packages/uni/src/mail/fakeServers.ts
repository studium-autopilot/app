/**
 * Test support: a small IMAP server (folders of prepared mails, AUTHENTICATE PLAIN, LIST, SELECT/EXAMINE, UID SEARCH,
 * FETCH, STORE, APPEND) and a small SMTP submission server (EHLO, STARTTLS, AUTH PLAIN, MAIL, RCPT, DATA) behind
 * `scriptedMailSockets`. `intercept` answers a line before the server does (a BYE, an unknown answer). Not part of the
 * package API.
 */
import { base64Decode, bytesToByteString } from "./bytes";
import type { Answer, ScriptedConnection, ScriptedServer } from "./testing";

export interface FakeMail {
  uid: number;
  flags: string[];
  /** INTERNALDATE as IMAP writes it. */
  date: string;
  /** ENVELOPE and BODYSTRUCTURE in IMAP syntax. */
  envelope: string;
  bodystructure: string;
  /** Body sections by part number ("1", "2"); "HEADER.FIELDS (REFERENCES)" for the References header. */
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
}

export const IMAP_CAPABILITIES = "IMAP4rev1 LITERAL+ ID ENABLE AUTH=PLAIN AUTH=LOGIN SASL-IR";

const literal = (text: string): string => `{${text.length}}\r\n${text}`;

/** A small IMAP server over `options.folders`; UIDs and flags change as the client stores and appends. */
export function fakeImapServer(options: FakeImapOptions): () => ScriptedServer {
  return () => {
    let selected: { name: string; readOnly: boolean } | null = null;
    let authenticated = false;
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
        const content = mail.parts[section];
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
      line(line) {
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
            ? ok("[CAPABILITY IMAP4rev1 IDLE MOVE UIDPLUS] Success")
            : `${tag} NO authentication failure\r\n`;
        }
        if (/^LOGOUT$/i.test(command)) return { reply: `* BYE logging out\r\n${ok()}`, close: true };
        if (/^(NOOP|CAPABILITY)$/i.test(command))
          return command === "CAPABILITY"
            ? `* CAPABILITY ${options.capabilities ?? IMAP_CAPABILITIES}\r\n${ok()}`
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
          return `* ${mails().length} EXISTS\r\n* OK [UIDVALIDITY 7] ok\r\n${ok(selected.readOnly ? "[READ-ONLY] done" : "[READ-WRITE] done")}`;
        }
        const search = /^UID SEARCH (.+)$/i.exec(command);
        if (search) {
          const criteria = search[1] ?? "";
          const uids = mails()
            .filter((mail) =>
              criteria === "UNSEEN"
                ? !mail.flags.includes("\\Seen")
                : criteria === "ALL" || inSet(mail.uid, criteria.replace(/^UID /, "")),
            )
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
        const store = /^UID STORE (\d+) \+FLAGS\.SILENT \(\\Seen\)$/i.exec(command);
        if (store) {
          if (selected?.readOnly) return `${tag} NO read-only\r\n`;
          const mail = mails().find((entry) => entry.uid === Number(store[1]));
          if (mail && !mail.flags.includes("\\Seen")) mail.flags.push("\\Seen");
          return ok();
        }
        const append = /^APPEND "([^"]+)" \(([^)]*)\) \{(\d+)\}$/i.exec(command);
        if (append) {
          const folder = options.folders[append[1] ?? ""];
          if (!folder) return `${tag} NO [TRYCREATE] no such mailbox\r\n`;
          return {
            reply: "+ go ahead\r\n",
            collect: { bytes: Number(append[3]) + 2 },
            onBytes: (bytes) => {
              const uid = Math.max(0, ...folder.map((mail) => mail.uid)) + 1;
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
