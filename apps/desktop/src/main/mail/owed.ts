/**
 * The answers a mail server still owes for the commands before the login (`line.ts`). The main process reads the first answer after
 * the login line as the login's (`loginAnswer.ts`) and stops masking the password there, so a command pipelined in front of the
 * login would have its answer read as the login's, and the scrubber disarmed before the real one came. The login is therefore
 * written only once every command before it was answered, and STARTTLS only once the server answered everything in plain text.
 *
 * Counted from the bytes as they go out and come in, whether or not the renderer read them: IMAP by tag (a tagged `OK`, `NO` or
 * `BAD` ends its command), SMTP by reply (the greeting first, then one per command line; a reply ends at a line whose code is not
 * followed by `-`).
 */
import type { MailServer } from "@studium-autopilot/uni";

export interface OwedAnswers {
  /** A write the guard passed before the login: whole command lines, each owed an answer. */
  wrote(bytes: Uint8Array): void;
  /** Bytes from the server before the login. */
  heard(chunk: Uint8Array): void;
  /** True when every command was answered and no line is half read. */
  settled(): boolean;
}

const IMAP_DONE = /^([A-Za-z0-9]{1,32}) (?:OK|NO|BAD)(?: |$)/i;
const SMTP_LAST = /^\d{3}(?: |$)/;

export function owedAnswers(server: MailServer): OwedAnswers {
  const tags = new Set<string>();
  // SMTP's greeting is owed from the start; IMAP's is untagged and ends nothing.
  let replies = server === "smtp" ? 1 : 0;
  let partial = "";

  const answered = (line: string) => {
    if (server === "imap") {
      const done = IMAP_DONE.exec(line);
      if (done) tags.delete((done[1] ?? "").toLowerCase());
    } else if (SMTP_LAST.test(line)) {
      replies = Math.max(0, replies - 1);
    }
  };

  return {
    wrote(bytes) {
      const lines = Buffer.from(bytes).toString("latin1").split("\r\n").slice(0, -1);
      for (const line of lines) {
        if (server === "imap") tags.add((line.split(" ")[0] ?? "").toLowerCase());
        else replies++;
      }
    },
    heard(chunk) {
      const lines = (partial + Buffer.from(chunk).toString("latin1")).split("\n");
      // A line that never ends keeps the login waiting; only its end is kept, to find that end.
      partial = (lines.pop() ?? "").slice(-8192);
      for (const line of lines) answered(line.replace(/\r$/, ""));
    },
    settled: () => tags.size === 0 && replies === 0 && partial === "",
  };
}
