import { describe, expect, it, vi } from "vitest";
import { INITIAL_LOGIN_STATE, recordOutcome } from "../login/policy";
import { fakeMailbox as setup, memoryStore, ok, START } from "./testing";

describe("the number of unread mails", () => {
  it("asks for the number only, reads no mail, and logs out when nothing else needs the connection", async () => {
    const { mailbox, writes } = setup({ trigger: "user" });
    expect(ok(await mailbox.unread())).toBe(3);
    // Nobody closes the mailbox: the count's own timer does (the fake clock's wait is over at once).
    await vi.waitFor(() => expect(writes().at(-1)).toContain("LOGOUT"));
    expect(writes().map((write) => write.trim().replace(/AUTHENTICATE PLAIN .*/, "AUTHENTICATE PLAIN …"))).toEqual([
      "a1 AUTHENTICATE PLAIN …",
      'a2 STATUS "INBOX" (UNSEEN)',
      "a3 LOGOUT",
    ]);
  });

  it("leaves its connection to a student who opens the Postfach meanwhile: one login for both", async () => {
    const { mailbox, sockets, writes } = setup({ trigger: "user" });
    const [count, list] = await Promise.all([mailbox.unread(), mailbox.list("inbox", { count: 5 })]);
    expect([ok(count), ok(list).mails.length]).toEqual([3, 5]);
    for (let i = 0; i < 20; i++) await Promise.resolve();
    ok(await mailbox.open("inbox", 3));
    expect(sockets.opened("imap")).toBe(1);
    expect(writes().filter((write) => write.includes("LOGOUT"))).toEqual([]);
  });

  it("sends no password after a rejection or in the pause, and leaves the student's own tap free", async () => {
    const paused = memoryStore(
      recordOutcome(
        INITIAL_LOGIN_STATE,
        "mail",
        { kind: "unclear", passwordSent: true, step: "password", trace: "" },
        START,
      ),
    );
    const waiting = setup({ trigger: "user", store: paused });
    expect(await waiting.mailbox.unread()).toEqual({
      kind: "login-failed",
      attempt: { kind: "refused", reason: "paused" },
    });
    expect(waiting.sockets.opened("imap")).toBe(0);
    ok(await waiting.mailbox.list("inbox", { count: 5 }));

    const locked = setup({ trigger: "user", store: memoryStore({ ...INITIAL_LOGIN_STATE, rejectedAt: START }) });
    expect(await locked.mailbox.unread()).toMatchObject({ attempt: { kind: "refused", reason: "rejected" } });
    expect(locked.sockets.opened("imap")).toBe(0);

    const offline = setup({ trigger: "user" });
    offline.sockets.failNextOpen("imap");
    expect(await offline.mailbox.unread()).toEqual({ kind: "unavailable", error: "network" });
    ok(await offline.mailbox.list("inbox", { count: 5 }));
  });
});
