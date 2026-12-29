import { describe, expect, it } from "vitest";
import { fakeImapServer } from "../src/mail/fakeServers";
import { fakeMail, memoryStore, PASSWORD, scriptedMailSockets, START, USER } from "../src/mail/testing";
import { probeImap } from "./mailChecks";

describe("the live probe", () => {
  it("opens every folder read-only and writes nothing", async () => {
    const folders = { INBOX: [fakeMail(1), fakeMail(2)], "Mail/sent": [fakeMail(3)], "Mail/drafts": [] };
    const sockets = scriptedMailSockets({ imap: fakeImapServer({ username: USER, password: PASSWORD, folders }) });
    const lines: string[] = [];
    await probeImap({
      sockets,
      credentials: { username: USER, readPassword: async () => PASSWORD },
      store: memoryStore(),
      clock: { now: () => START },
      sleep: async () => undefined,
      report: (line) => void lines.push(line),
    });
    // It came as far as the conversation, the last of the reads that open folders of their own.
    expect(lines.some((line) => /^conversation: \d+ other mails$/.test(line))).toBe(true);
    expect(lines).toContain("seen flags unchanged: yes");
    const writes = sockets.connections.flatMap((connection) => connection.writes);
    expect(writes.some((write) => write.includes("EXAMINE"))).toBe(true);
    expect(writes.filter((write) => /\b(?:SELECT|STORE|APPEND|MOVE|COPY|EXPUNGE)\b/.test(write))).toEqual([]);
  });
});
