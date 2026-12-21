import type { Mailbox, MailMessage, MailSummary } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { followMailbox, knownMail, loadFolder, openedMail, rememberOpened } from "./mailSession";

const summary = (uid: number): MailSummary =>
  ({ uid, folder: "inbox", subject: `Betreff ${uid}`, seen: false }) as unknown as MailSummary;
const message = (uid: number): MailMessage => ({ summary: summary(uid) }) as unknown as MailMessage;

/** A mailbox whose list answers with the given mails, or throws. */
function fakeMailbox(answer: "ok" | "throws"): Mailbox {
  return {
    close: () => Promise.resolve(),
    list: () =>
      answer === "throws"
        ? Promise.reject(new Error("connection reset"))
        : Promise.resolve({ kind: "ok", value: { mails: [summary(7)], total: 1, unseen: 1, older: null } }),
  } as unknown as Mailbox;
}

describe("the Postfach's session", () => {
  it("shows one login's mails to that login only, and drops them at sign-out", async () => {
    const first = fakeMailbox("ok");
    expect(await loadFolder(first, "inbox", "first", 0)).toBe("done");
    rememberOpened(first, message(7));
    expect(knownMail(first, "inbox", 7)?.uid).toBe(7);
    expect(openedMail(first, "inbox", 7)).not.toBeNull();

    const second = fakeMailbox("ok");
    expect(knownMail(second, "inbox", 7)).toBeNull();
    expect(openedMail(second, "inbox", 7)).toBeNull();
    expect(knownMail(null, "inbox", 7)).toBeNull();

    followMailbox(null);
    expect(knownMail(first, "inbox", 7)).toBeNull();
    expect(openedMail(first, "inbox", 7)).toBeNull();
  });

  it("stops loading when the list throws, so a pull can try again", async () => {
    const mailbox = fakeMailbox("throws");
    expect(await loadFolder(mailbox, "sent", "first", 0)).toBe("failed");
    // Loading again runs a new load instead of joining one that never ends.
    expect(await loadFolder(mailbox, "sent", "refresh", 1)).toBe("failed");
    followMailbox(null);
  });
});
