import { describe, expect, it } from "vitest";
import { createWriteGuard, placeholderPatterns } from "./writeGuard";

const PLACEHOLDER = "sa-stored-password-0123456789abcdef0123456789abcdef";
const bytes = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));
const plain = (password: string, user = "zxabc01", authzid = "") => Buffer.from(`${authzid}\u0000${user}\u0000${password}`, "utf8").toString("base64");

describe("the IMAP write guard", () => {
  it("knows the placeholder's login only as one whole AUTHENTICATE PLAIN line, after CAPABILITY at most", () => {
    const guard = createWriteGuard("imap", PLACEHOLDER);
    expect(guard.check(bytes("a1 CAPABILITY\r\n"))).toEqual({ kind: "pass" });
    expect(guard.check(bytes(`a2 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`))).toEqual({ kind: "login", tag: "a2", username: "zxabc01" });
    expect(guard.check(bytes('a3 SELECT "INBOX"\r\n'))).toEqual({ kind: "pass" });
  });

  it("refuses every other login and every command before the login but CAPABILITY, NOOP and LOGOUT", () => {
    const refused = [
      `a1 AUTHENTICATE PLAIN ${plain("ein anderes Passwort")}\r\n`,
      `a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER, "zxabc01", "admin")}\r\n`,
      `a1 AUTHENTICATE PLAIN ${plain(`${PLACEHOLDER}x`)}\r\n`,
      // Not canonical base64 (padding dropped).
      `a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER, "zxabc1").replace(/=+$/, "")}\r\n`,
      `a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}`,
      `a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\na2 NOOP\r\n`,
      `a0 CAPABILITY\r\na1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`,
      `a1 LOGIN zxabc01 ${PLACEHOLDER}\r\n`,
      "a1 LOGIN zxabc01 geraten\r\n",
      "a1 AUTHENTICATE LOGIN\r\n",
      'a1 SELECT "INBOX"\r\n',
      "a1 CAPABILITY",
    ];
    for (const write of refused) {
      const guard = createWriteGuard("imap", PLACEHOLDER);
      expect(guard.check(bytes(write)), write).toEqual({ kind: "refuse" });
      // A refusal is final.
      expect(guard.check(bytes("a9 NOOP\r\n"))).toEqual({ kind: "refuse" });
    }
  });

  it("refuses the login under a tag a command before it used, in any case, so that command's answer can't pass for the login's", () => {
    for (const before of ["a1 NOOP\r\n", "a1 CAPABILITY\r\n", "A1 NOOP\r\n", "a0 CAPABILITY\r\na1 NOOP\r\n"]) {
      const guard = createWriteGuard("imap", PLACEHOLDER);
      expect(guard.check(bytes(before)), before).toEqual({ kind: "pass" });
      expect(guard.check(bytes(`a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`)), before).toEqual({ kind: "refuse" });
    }
    const other = createWriteGuard("imap", PLACEHOLDER);
    expect(other.check(bytes("a0 NOOP\r\n"))).toEqual({ kind: "pass" });
    expect(other.check(bytes(`a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`)).kind).toBe("login");
  });

  it("takes one login per connection: a second one carries the placeholder, which is refused", () => {
    const guard = createWriteGuard("imap", PLACEHOLDER);
    expect(guard.check(bytes(`a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`)).kind).toBe("login");
    expect(guard.check(bytes(`a2 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`))).toEqual({ kind: "refuse" });
  });

  it("refuses the placeholder after the login anywhere: plain, in base64 at every offset, split across writes", () => {
    const after = () => {
      const guard = createWriteGuard("imap", PLACEHOLDER);
      guard.check(bytes(`a1 AUTHENTICATE PLAIN ${plain(PLACEHOLDER)}\r\n`));
      return guard;
    };
    expect(after().check(bytes(`a2 APPEND "Mail/sent" (\\Seen) {80}\r\nSubject: x\r\n\r\nMein Passwort: ${PLACEHOLDER}\r\n`))).toEqual({ kind: "refuse" });
    for (const lead of ["", "x", "xy", "xyz", "Anhang: "]) {
      const encoded = Buffer.from(`${lead}${PLACEHOLDER} und mehr`, "utf8").toString("base64");
      expect(after().check(bytes(`${encoded}\r\n`)), lead).toEqual({ kind: "refuse" });
    }
    const split = after();
    expect(split.check(bytes(`Mein Passwort: ${PLACEHOLDER.slice(0, 20)}`))).toEqual({ kind: "pass" });
    expect(split.check(bytes(`${PLACEHOLDER.slice(20)}\r\n`))).toEqual({ kind: "refuse" });
    expect(after().check(bytes("a2 UID FETCH 1:* (FLAGS)\r\n"))).toEqual({ kind: "pass" });
  });

  it("finds the placeholder's base64 at each of the three offsets a base64 run can start at", () => {
    const patterns = placeholderPatterns(PLACEHOLDER).slice(1);
    for (const offset of [0, 1, 2]) {
      const encoded = Buffer.from(Buffer.concat([Buffer.alloc(offset, 0x41), Buffer.from(PLACEHOLDER)])).toString("base64");
      expect(patterns.some((pattern) => encoded.includes(pattern.toString("latin1"))), String(offset)).toBe(true);
    }
  });
});

describe("the SMTP write guard", () => {
  it("lets only EHLO, STARTTLS and the like go out in plain text, never a login or a mail", () => {
    for (const write of [
      `AUTH PLAIN ${plain(PLACEHOLDER)}\r\n`,
      "AUTH LOGIN\r\n",
      "MAIL FROM:<a@b>\r\n",
      "DATA\r\n",
      "EHLO [127.0.0.1]",
      "EHLO [127.0.0.1]\r\nAUTH PLAIN x\r\n",
      `EHLO ${PLACEHOLDER}\r\n`,
    ]) {
      expect(createWriteGuard("smtp", PLACEHOLDER).check(bytes(write)), write).toEqual({ kind: "refuse" });
    }
    const guard = createWriteGuard("smtp", PLACEHOLDER);
    expect(guard.check(bytes("EHLO [127.0.0.1]\r\n"))).toEqual({ kind: "pass" });
    expect(guard.mayStartTls()).toBe(false);
    expect(guard.check(bytes("STARTTLS\r\n"))).toEqual({ kind: "pass" });
    expect(guard.mayStartTls()).toBe(true);
  });

  it("takes the placeholder's AUTH PLAIN only after STARTTLS and EHLO, then passes the mail but not the placeholder in it", () => {
    const guard = createWriteGuard("smtp", PLACEHOLDER);
    guard.check(bytes("EHLO [127.0.0.1]\r\n"));
    guard.check(bytes("STARTTLS\r\n"));
    guard.secured();
    expect(guard.mayStartTls()).toBe(false);
    expect(guard.check(bytes("EHLO [127.0.0.1]\r\n"))).toEqual({ kind: "pass" });
    expect(guard.check(bytes(`AUTH PLAIN ${plain(PLACEHOLDER)}\r\n`))).toEqual({ kind: "login", tag: null, username: "zxabc01" });
    for (const line of ["MAIL FROM:<a@b> SIZE=10\r\n", "RCPT TO:<c@d>\r\n", "DATA\r\n", "Hallo\r\n.\r\n"]) expect(guard.check(bytes(line))).toEqual({ kind: "pass" });
    expect(guard.check(bytes(`Mein Passwort ist ${PLACEHOLDER}\r\n.\r\n`))).toEqual({ kind: "refuse" });
  });

  it("refuses a mail before the login, also after STARTTLS", () => {
    const guard = createWriteGuard("smtp", PLACEHOLDER);
    guard.check(bytes("STARTTLS\r\n"));
    guard.secured();
    expect(guard.check(bytes("MAIL FROM:<a@b>\r\n"))).toEqual({ kind: "refuse" });
  });
});
