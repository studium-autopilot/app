// The live mail probe's checks against the fake servers: they read without changing anything, never send, and report
// nothing a mail says.
import { describe, expect, it } from "vitest";
import { fakeImapServer, fakeMail, fakeSmtpServer, memoryStore, PASSWORD, scriptedMailSockets, START, USER } from "../src/mail/testing";
import { probeImap, probeSubmission } from "./mailChecks";

function setup(password = PASSWORD) {
  const sent = [fakeMail(1, { from: '("Erika Musterfrau" NIL "erika.musterfrau" "student.example.org")' })];
  const inbox = [1, 2, 3].map((uid) => fakeMail(uid, { subject: `Geheimer Betreff ${uid}`, flags: uid === 1 ? ["\\Seen"] : [] }));
  const folders = { INBOX: inbox, "Mail/sent": sent };
  const sockets = scriptedMailSockets({
    imap: fakeImapServer({ username: USER, password: PASSWORD, folders }),
    smtp: fakeSmtpServer({ username: USER, password: PASSWORD }),
  });
  const lines: string[] = [];
  const time = { now: START };
  const deps = {
    sockets, credentials: { username: USER, readPassword: async () => password }, store: memoryStore(), clock: { now: () => time.now },
    sleep: async (ms: number) => void (time.now += ms), report: (line: string) => void lines.push(line),
  };
  return { deps, sockets, lines, folders };
}

describe("mail probe", () => {
  it("reads without changing anything and asks SMTP without sending", async () => {
    const { deps, sockets, lines, folders } = setup();
    const sender = await probeImap(deps);
    await probeSubmission(deps, sender);
    expect(lines).toEqual([
      "imap login: ok",
      "imap capabilities: 4 words; IDLE yes, MOVE yes, UIDPLUS yes, SPECIAL-USE no, CONDSTORE no, QRESYNC no, ESEARCH no, LITERAL+ no, NAMESPACE no",
      "folders: sent by configured name, drafts by configured name",
      "inbox: total 3, unseen 2, page 3, older no",
      "  newest #1: from yes, to 1, subject 18 chars, attachments no, size <10k, seen no",
      "  newest #2: from yes, to 1, subject 18 chars, attachments no, size <10k, seen no",
      "  newest #3: from yes, to 1, subject 18 chars, attachments no, size <10k, seen yes",
      "open newest (read-only): source plain, blocks paragraph 2, text 17 chars, truncated no, attachments 0 (-), cc 0, references 1",
      "seen flags unchanged: yes",
      "sender addresses: 1, domains student.example.org",
      "imap logout",
      "smtp login: ok",
      "smtp extensions: 8BITMIME AUTH ENHANCEDSTATUSCODES PIPELINING SIZE; size limit 62914560",
      "MAIL FROM (own address): 250 2.1.0",
      "RCPT TO (own address): 250 2.1.5",
      "RSET: 250 2.0.0",
      "smtp quit",
    ]);
    const output = lines.join("\n");
    for (const secret of ["Geheimer", "erika", "Erika", "Musterfrau", "Hallo", "Grüße", USER, PASSWORD]) expect(output).not.toContain(secret);
    const imap = sockets.connections.filter((connection) => connection.server === "imap").flatMap((connection) => connection.writes);
    expect(imap.some((write) => /\b(SELECT|STORE|APPEND|EXPUNGE)\b|BODY\[/.test(write))).toBe(false);
    expect(folders.INBOX.map((mail) => mail.flags)).toEqual([["\\Seen"], [], []]);
    const smtp = sockets.connections.filter((connection) => connection.server === "smtp").flatMap((connection) => connection.writes);
    expect(smtp.some((write) => /^DATA/i.test(write))).toBe(false);
    expect(smtp.at(-1)).toBe("QUIT\r\n");
  });

  it("stops at a rejected password and doesn't try SMTP with it", async () => {
    const { deps, sockets, lines } = setup("falsch");
    await probeSubmission(deps, await probeImap(deps));
    expect(lines).toEqual(["imap login: rejected", "smtp login: refused-rejected"]);
    expect(sockets.opened("smtp")).toBe(0);
  });
});
