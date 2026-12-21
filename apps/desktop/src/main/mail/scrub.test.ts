import { describe, expect, it } from "vitest";
import { createLoginAnswer } from "./loginAnswer";
import { createScrubber } from "./scrub";

const SECRET = "Sentinel-Mail-4711!";
const TOKEN = Buffer.from(`\u0000zxabc01\u0000${SECRET}`, "utf8").toString("base64");
const bytes = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));
const text = (data: Uint8Array) => Buffer.from(data).toString("latin1");

describe("mail scrubber and login answer parser", () => {
  it("masks password and credential across chunk splits and wipes secret buffers on disarm", () => {
    const password = Buffer.from(SECRET, "utf8");
    const token = Buffer.from(TOKEN, "latin1");
    const scrubber = createScrubber();
    scrubber.arm([password, token]);
    const answer = `a1 BAD ${TOKEN} (${SECRET})\r\n`;
    const split = answer.indexOf(SECRET) + 5;
    const out =
      text(scrubber.pass(bytes(answer.slice(0, split)))) +
      text(scrubber.pass(bytes(answer.slice(split)))) +
      text(scrubber.flush());
    expect(out).toHaveLength(answer.length);
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain(TOKEN);
    scrubber.disarm();
    expect(password.every((b) => b === 0) && token.every((b) => b === 0)).toBe(true);
    expect(text(scrubber.pass(bytes(SECRET)))).toBe(SECRET);
  });

  it("classifies IMAP and SMTP login answers including split chunks and tag matching", () => {
    const imap = (...lines: string[]) => {
      const answer = createLoginAnswer("imap", "a2");
      return lines.map((l) => answer.feed(bytes(l))).find((d) => d !== null)?.outcome.kind ?? null;
    };
    const smtp = (...lines: string[]) => {
      const answer = createLoginAnswer("smtp", null);
      return lines.map((l) => answer.feed(bytes(l))).find((d) => d !== null)?.outcome.kind ?? null;
    };
    expect(imap("a1 OK done\r\n", "a2 NO [AUTHENTICATIONFAILED] Bad\r\n")).toBe("rejected");
    expect(imap("a2 NO [ALERT] Disabled\r\n")).toBe("unclear");
    expect(imap("a2 O", "K done\r\n")).toBe("ok");
    expect(smtp("235 2.7.0 ok\r\n")).toBe("ok");
    expect(smtp("535-5.7.8 Error:\r\n", "535 5.7.8 authentication failed\r\n")).toBe("rejected");
    expect(smtp("535 5.7.0 other\r\n")).toBe("unclear");
  });
});
