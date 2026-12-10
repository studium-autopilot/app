import { afterEach, describe, expect, it, vi } from "vitest";
import { INITIAL_LOGIN_STATE } from "@studium-autopilot/uni";
import { mailRig, plainToken, PLACEHOLDER, START, type MailRig } from "./testing/mailRig";

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

const DAY = 24 * 60 * 60 * 1000;
const authentications = (r: MailRig) => r.imap.all().split("AUTHENTICATE").length - 1;
const until = async (done: () => boolean) => {
  for (let i = 0; i < 100 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 20));
};

describe("the login rules for the Postfach, kept by the main process", () => {
  it("a rejected password locks it: the next login never gets the stored password, whatever the renderer believes", async () => {
    rig = await mailRig({ stored: { username: "zxabc01", password: "falsch" } });
    expect((await rig.mailbox().list("inbox", { count: 5 })).kind).toBe("login-failed");
    expect(rig.state().rejectedAt).toBe(START);
    // A new mailbox with a fresh login state of its own (as after a restart) tries again; the main process says no.
    const again = rig.mailbox();
    expect(await again.list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(1);
    expect(rig.storedReads()).toBe(1);
    await again.close();
  });

  it("a password the university refused elsewhere (ILIAS) never goes to the mail server", async () => {
    rig = await mailRig({ state: { ...INITIAL_LOGIN_STATE, rejectedAt: START - 1000 } });
    expect(await rig.mailbox().list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(0);
    expect(rig.storedReads()).toBe(0);
  });

  it("an unclear answer pauses mail logins for 24 hours, also the ones the student starts", async () => {
    let refuseOnce = true;
    rig = await mailRig({
      imap: {
        intercept: (line, tag) => {
          if (!line.includes("AUTHENTICATE") || !refuseOnce) return null;
          refuseOnce = false;
          return `${tag} NO [ALERT] Account temporarily disabled\r\n`;
        },
      },
    });
    expect((await rig.mailbox().list("inbox", { count: 5 })).kind).toBe("login-failed");
    expect(rig.state().services.mail?.pausedUntil).toBe(START + DAY);
    const tap = rig.mailbox();
    expect(await tap.list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(1);
    await tap.close();
    rig.advance(DAY + 1);
    const later = rig.mailbox();
    expect((await later.list("inbox", { count: 5 })).kind).toBe("ok");
    expect(authentications(rig)).toBe(2);
    await later.close();
  });

  it("reads the answer to a login itself: a renderer that closes right after the login line still gets the password locked", async () => {
    rig = await mailRig({ stored: { username: "zxabc01", password: "falsch" } });
    const socket = await rig.sockets.open("imap");
    await socket.read(5_000);
    await socket.write(new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1")));
    await socket.close();
    await until(() => rig!.state().rejectedAt !== null);
    expect(rig.state().rejectedAt).toBe(START);
  });

  it("never takes an earlier command's answer for the login's: a wrong password stays locked when a NOOP under the login's tag came first", async () => {
    rig = await mailRig({ stored: { username: "zxabc01", password: "falsch" } });
    const login = new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
    const sameTag = await rig.sockets.open("imap");
    await sameTag.read(5_000);
    await sameTag.write(new Uint8Array(Buffer.from("a1 NOOP\r\n", "latin1")));
    await expect(sameTag.write(login)).rejects.toMatchObject({ kind: "blocked-host" });
    await sameTag.close();
    expect(authentications(rig)).toBe(0);
    expect(rig.storedReads()).toBe(0);
    // The login as packages/uni sends it gets the server's real answer: rejected, and locked from then on.
    expect((await rig.mailbox().list("inbox", { count: 5 })).kind).toBe("login-failed");
    expect(rig.state().rejectedAt).toBe(START);
    const again = rig.mailbox();
    expect(await again.list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(1);
    await again.close();
  });

  it("lets no second stored-password login out while one is unanswered: the next one is refused and pauses mail for 24 h", async () => {
    // A server that never answers AUTHENTICATE; the renderer opens, logs in and closes, again and again.
    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    const tries: string[] = [];
    for (let i = 0; i < 5; i++) {
      const socket = await rig.sockets.open("imap").catch((error: { kind?: string }) => (tries.push(`open:${error.kind}`), null));
      if (!socket) continue;
      await socket.read(5_000);
      const login = new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
      tries.push(await socket.write(login).then(() => "written", (error: { kind?: string }) => `write:${error.kind}`));
      await socket.close();
    }
    await until(() => authentications(rig!) > 0);
    expect(authentications(rig)).toBe(1);
    expect(rig.storedReads()).toBe(1);
    expect(tries[0]).toBe("written");
    expect(tries[1]).toBe("write:blocked-host");
    expect(rig.state().services.mail?.pausedUntil).toBe(START + DAY);
  });

  it("lets one of two logins written at once on two connections out, refuses the other and pauses mail", async () => {
    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    const first = await rig.sockets.open("imap");
    const second = await rig.sockets.open("imap");
    await Promise.all([first.read(5_000), second.read(5_000)]);
    const login = () => new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
    const outcome = (error: { kind?: string }) => `write:${error.kind}`;
    // Both writes start before either has claimed the login, so both read the login state while no login is out yet.
    const tries = await Promise.all([first.write(login()).then(() => "written", outcome), second.write(login()).then(() => "written", outcome)]);
    await until(() => authentications(rig!) > 0);
    expect(tries.sort()).toEqual(["write:blocked-host", "written"]);
    expect(authentications(rig)).toBe(1);
    expect(rig.storedReads()).toBe(1);
    expect(rig.state().services.mail?.pausedUntil).toBe(START + DAY);
    await first.close();
    await second.close();
  });

  it("waits for a closed connection's login answer a minute from the login, so a retry after the renderer gave up goes out", async () => {
    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], shouldAdvanceTime: true });
    try {
      const login = () => new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
      const first = await rig.sockets.open("imap");
      await first.read(5_000);
      await first.write(login());
      await until(() => authentications(rig!) > 0);
      // The renderer waits for the answer, gives up and closes; the student taps "retry" once the spacing allows.
      vi.advanceTimersByTime(50_000);
      await first.close();
      vi.advanceTimersByTime(11_000);
      const second = await rig.sockets.open("imap");
      await second.read(5_000);
      expect(await second.write(login()).then(() => "written", (error: { kind?: string }) => `write:${error.kind}`)).toBe("written");
      await until(() => authentications(rig!) > 1);
      expect(authentications(rig)).toBe(2);
      expect(rig.state().services.mail?.pausedUntil ?? null).toBe(null);
      await second.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts a closed connection that still waits for its login's answer toward the two per server", async () => {
    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    const waiting = await rig.sockets.open("imap");
    await waiting.read(5_000);
    await waiting.write(new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1")));
    await waiting.close();
    const second = await rig.sockets.open("imap");
    await expect(rig.sockets.open("imap")).rejects.toMatchObject({ kind: "network" });
    await second.close();
    // Once the waiting one is down, there is room again.
    rig.imap.dropAll();
    let third: Awaited<ReturnType<MailRig["sockets"]["open"]>> | null = null;
    for (let i = 0; i < 100 && !third; i++) third = await rig.sockets.open("imap").catch(() => new Promise<null>((resolve) => setTimeout(() => resolve(null), 20)));
    expect(third).not.toBeNull();
    await third?.close();
  });

  it("a pause kept from before holds, and saving a password starts the rules over, as for ILIAS", async () => {
    rig = await mailRig({ state: { ...INITIAL_LOGIN_STATE, services: { ...INITIAL_LOGIN_STATE.services, mail: { pausedUntil: START + DAY, interactive: null } } } });
    const paused = rig.mailbox();
    expect(await paused.list("inbox", { count: 5 })).toMatchObject({ kind: "unavailable", error: "blocked-host" });
    expect(authentications(rig)).toBe(0);
    await paused.close();
    await rig.passwordSaved();
    rig.advance(60_000);
    const after = rig.mailbox();
    expect((await after.list("inbox", { count: 5 })).kind).toBe("ok");
    await after.close();
  });
});
