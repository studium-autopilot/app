import { describe, expect, it } from "vitest";
import { createLoginAnswer } from "./loginAnswer";
import { createScrubber } from "./scrub";

const SECRET = "Sentinel-Mail-4711!";
const TOKEN = Buffer.from(`\u0000zxabc01\u0000${SECRET}`, "utf8").toString("base64");
const bytes = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));
const text = (data: Uint8Array) => Buffer.from(data).toString("latin1");

function armed() {
  const scrubber = createScrubber();
  scrubber.arm([Buffer.from(SECRET, "utf8"), Buffer.from(TOKEN, "latin1")]);
  return scrubber;
}

describe("the scrubber", () => {
  it("passes everything before the login, and masks the password and the credential after it, keeping lengths", () => {
    const before = createScrubber();
    expect(text(before.pass(bytes(`* OK ${SECRET}\r\n`)))).toBe(`* OK ${SECRET}\r\n`);
    const answer = `a1 BAD invalid command a1 AUTHENTICATE PLAIN ${TOKEN} (${SECRET})\r\n`;
    const out = text(armed().pass(bytes(answer)));
    expect(out).toHaveLength(answer.length);
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain(TOKEN);
    expect(out).toBe(`a1 BAD invalid command a1 AUTHENTICATE PLAIN ${"*".repeat(TOKEN.length)} (${"*".repeat(SECRET.length)})\r\n`);
  });

  it("masks them also when a chunk ends inside one, at every split", () => {
    const answer = `* 1 FETCH (BODY[1] {40}\r\nPasswort: ${SECRET} und ${TOKEN}.\r\n)\r\n`;
    for (let split = 1; split < answer.length; split++) {
      const scrubber = armed();
      const out = text(scrubber.pass(bytes(answer.slice(0, split)))) + text(scrubber.pass(bytes(answer.slice(split)))) + text(scrubber.flush());
      expect(out, String(split)).toHaveLength(answer.length);
      expect(out, String(split)).not.toContain(SECRET);
      expect(out, String(split)).not.toContain(TOKEN);
    }
  });

  it("holds back only what could be the start of one, so a line's end is never delayed", () => {
    const scrubber = armed();
    expect(text(scrubber.pass(bytes("a2 OK done\r\n")))).toBe("a2 OK done\r\n");
    expect(text(scrubber.pass(bytes("Sentinel")))).toBe("");
    expect(scrubber.holding()).toBe(true);
    expect(text(scrubber.pass(bytes("s\r\n")))).toBe("Sentinels\r\n");
    expect(text(scrubber.pass(bytes("Sent")))).toBe("");
    expect(text(scrubber.flush())).toBe("****");
  });

  it("once disarmed, hands what it held over masked and passes everything as it is, the password included", () => {
    const scrubber = armed();
    expect(text(scrubber.pass(bytes("a1 OK Success\r\nSent")))).toBe("a1 OK Success\r\n");
    expect(text(scrubber.disarm())).toBe("****");
    expect(text(scrubber.pass(bytes(`Rate: ${SECRET}\r\n`)))).toBe(`Rate: ${SECRET}\r\n`);
    expect(scrubber.holding()).toBe(false);
  });

  it("wipes the buffers it was armed with when disarmed", () => {
    const password = Buffer.from(SECRET, "utf8");
    const token = Buffer.from(TOKEN, "latin1");
    const scrubber = createScrubber();
    scrubber.arm([password, token]);
    expect(text(scrubber.pass(bytes(`x ${SECRET}\r\n`)))).toBe(`x ${"*".repeat(SECRET.length)}\r\n`);
    scrubber.disarm();
    expect(password.every((byte) => byte === 0)).toBe(true);
    expect(token.every((byte) => byte === 0)).toBe(true);
  });
});

describe("the login answer", () => {
  const imap = (...lines: string[]) => {
    const answer = createLoginAnswer("imap", "a2");
    return lines.map((line) => answer.feed(bytes(line))).find((decided) => decided !== null)?.outcome.kind ?? null;
  };
  const smtp = (...lines: string[]) => {
    const answer = createLoginAnswer("smtp", null);
    return lines.map((line) => answer.feed(bytes(line))).find((decided) => decided !== null)?.outcome.kind ?? null;
  };

  it("says where in the chunk the answer ends, also when it began in an earlier one", () => {
    const one = createLoginAnswer("imap", "a2");
    expect(one.feed(bytes("* CAPABILITY X\r\na2 OK done\r\n* 4 FETCH (BODY[] {3}\r\nabc)\r\n"))?.end).toBe("* CAPABILITY X\r\na2 OK done\r\n".length);
    const split = createLoginAnswer("imap", "a2");
    expect(split.feed(bytes("a2 O"))).toBe(null);
    expect(split.feed(bytes("K done\r\na3 OK"))?.end).toBe("K done\r\n".length);
    const smtpSplit = createLoginAnswer("smtp", null);
    expect(smtpSplit.feed(bytes("235-ok\r\n"))).toBe(null);
    expect(smtpSplit.feed(bytes("235 2.7.0 fine\r\n250 next\r\n"))?.end).toBe("235 2.7.0 fine\r\n".length);
  });

  it("reads IMAP's tagged answer as packages/uni's login does", () => {
    expect(imap("* CAPABILITY IMAP4rev1\r\n", "a2 OK [CAPABILITY IMAP4rev1] Success\r\n")).toBe("ok");
    expect(imap("a2 NO [AUTHENTICATIONFAILED] Invalid credentials\r\n")).toBe("rejected");
    expect(imap("a2 NO authentication failure\r\n")).toBe("rejected");
    expect(imap("a2 NO [UNAVAILABLE] Try later\r\n")).toBe("unavailable");
    expect(imap("a2 NO [ALERT] Account disabled\r\n")).toBe("unclear");
    expect(imap("+ \r\n", "a2 BAD cancelled\r\n")).toBe("unclear");
    // Only the login's own tag decides: an earlier command's answer is never read as the login's.
    expect(imap("a3 OK\r\n")).toBe(null);
    expect(imap("a1 OK done\r\n", "a2 NO [AUTHENTICATIONFAILED] Invalid credentials\r\n")).toBe("rejected");
    // Untagged data counts toward the answer's size: past 64 KB without the tagged line, it is unclear.
    expect(imap(`* ${"x".repeat(70 * 1024)}\r\n`)).toBe("unclear");
    expect(imap(...Array.from({ length: 3000 }, () => "* 1 EXISTS with some more text\r\n"))).toBe("unclear");
    expect(imap("a2 O", "K done\r\n")).toBe("ok");
    expect(imap("* OK still thinking\r\n")).toBe(null);
  });

  it("reads SMTP's reply, also over several lines", () => {
    expect(smtp("235 2.7.0 Authentication successful\r\n")).toBe("ok");
    expect(smtp("535 5.7.8 Error: authentication failed: authentication failure\r\n")).toBe("rejected");
    expect(smtp("535-5.7.8 Error:\r\n", "535 5.7.8 try again\r\n")).toBe("rejected");
    expect(smtp("454 4.7.0 Temporary authentication failure\r\n")).toBe("unavailable");
    expect(smtp("334 \r\n")).toBe("unclear");
    expect(smtp("535 5.7.0 something else\r\n")).toBe("unclear");
  });
});
