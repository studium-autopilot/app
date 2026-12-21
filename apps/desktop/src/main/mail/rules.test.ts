import { afterEach, describe, expect, it } from "vitest";
import { INITIAL_LOGIN_STATE } from "@studium-autopilot/uni";
import { mailRig, plainToken, PLACEHOLDER, START, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

const DAY = 24 * 60 * 60 * 1000;
const authentications = (r: MailRig) => r.imap.all().split("AUTHENTICATE").length - 1;

describe("mail login lock and 24 h pause in main process", () => {
  it("locks after a rejected password (or an ILIAS rejection) until a new password is saved", async () => {
    rig = await mailRig({ stored: { username: "zxabc01", password: "falsch" } });
    expect((await rig.mailbox().list("inbox", { count: 5 })).kind).toBe("login-failed");
    expect(rig.state().rejectedAt).toBe(START);
    const again = rig.mailbox();
    expect(await again.list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(1);
    await again.close();
    await rig.close();
    rig = null;

    rig = await mailRig({ state: { ...INITIAL_LOGIN_STATE, rejectedAt: START - 1000 } });
    expect(await rig.mailbox().list("inbox", { count: 5 })).toMatchObject({
      kind: "unavailable",
      error: "blocked-host",
    });
    expect(authentications(rig)).toBe(0);
  });

  it("pauses mail for 24 h on unclear answer or concurrent unanswered logins, and resets on password save", async () => {
    let refuseOnce = true;
    rig = await mailRig({
      imap: {
        intercept: (line, tag) =>
          line.includes("AUTHENTICATE") && refuseOnce ? ((refuseOnce = false), `${tag} NO [ALERT] Disabled\r\n`) : null,
      },
    });
    expect((await rig.mailbox().list("inbox", { count: 5 })).kind).toBe("login-failed");
    expect(rig.state().services.mail?.pausedUntil).toBe(START + DAY);
    expect(await rig.mailbox().list("inbox", { count: 5 })).toMatchObject({
      kind: "unavailable",
      error: "blocked-host",
    });
    await rig.passwordSaved();
    rig.advance(60_000);
    const after = rig.mailbox();
    expect((await after.list("inbox", { count: 5 })).kind).toBe("ok");
    await after.close();
    await rig.close();
    rig = null;

    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    const [first, second] = [await rig.sockets.open("imap"), await rig.sockets.open("imap")];
    await Promise.all([first.read(5_000), second.read(5_000)]);
    const login = () => new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
    const outcome = (e: { kind?: string }) => `write:${e.kind}`;
    const tries = await Promise.all([
      first.write(login()).then(() => "written", outcome),
      second.write(login()).then(() => "written", outcome),
    ]);
    expect(tries.sort()).toEqual(["write:blocked-host", "written"]);
    expect(rig.state().services.mail?.pausedUntil).toBe(START + DAY);
    await first.close();
    await second.close();
  });
});
