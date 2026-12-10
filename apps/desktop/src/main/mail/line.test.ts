import { afterEach, describe, expect, it, vi } from "vitest";
import { mailRig, plainToken, PLACEHOLDER, SECRET, USER, type MailRig } from "./testing/mailRig";
import type * as ScrubModule from "./scrub";
import type * as WriteGuardModule from "./writeGuard";

/** What each connection's scrubber was armed with: the line's copies of the password and the credential. */
const { armed } = vi.hoisted(() => ({ armed: [] as Uint8Array[][] }));
vi.mock("./scrub", async (importOriginal) => {
  const real = await importOriginal<typeof ScrubModule>();
  return {
    ...real,
    createScrubber: () => {
      const scrubber = real.createScrubber();
      return { ...scrubber, arm: (secrets: readonly Uint8Array[]) => (armed.push([...secrets]), scrubber.arm(secrets)) };
    },
  };
});

/**
 * The write guard already refuses a login before STARTTLS. The line checks on its own that the connection is TLS before it reads
 * the stored password: this proves that check with a guard that takes `AUTH PLAIN` as the login at any time.
 */
vi.mock("./writeGuard", async (importOriginal) => {
  const real = await importOriginal<typeof WriteGuardModule>();
  return {
    ...real,
    createWriteGuard: (...args: Parameters<typeof real.createWriteGuard>) => {
      const guard = real.createWriteGuard(...args);
      return {
        ...guard,
        check: (bytes: Uint8Array) =>
          Buffer.from(bytes).toString("latin1").startsWith("AUTH PLAIN ") ? { kind: "login" as const, tag: null, username: USER } : guard.check(bytes),
      };
    },
  };
});

let rig: MailRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
});

describe("a mail connection's own check before the login", () => {
  it("writes the stored password only on a connection that is TLS, even when the write guard let the login through", async () => {
    rig = await mailRig();
    const socket = await rig.sockets.open("smtp");
    await socket.read(5_000);
    const login = new Uint8Array(Buffer.from(`AUTH PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1"));
    await expect(socket.write(login)).rejects.toMatchObject({ kind: "blocked-host" });
    expect(rig.storedReads()).toBe(0);
    expect(rig.smtp.all()).not.toContain(plainToken(SECRET));
    expect(rig.smtp.all()).not.toContain("AUTH");
  });
});

describe("a mail connection's copies of the password", () => {
  it("are wiped also when no answer to the login comes", async () => {
    armed.length = 0;
    rig = await mailRig({ imap: { intercept: (line) => (line.includes("AUTHENTICATE") ? { reply: "" } : null) } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], shouldAdvanceTime: true });
    try {
      const socket = await rig.sockets.open("imap");
      await socket.read(5_000);
      await socket.write(new Uint8Array(Buffer.from(`a1 AUTHENTICATE PLAIN ${plainToken(PLACEHOLDER)}\r\n`, "latin1")));
      expect(armed).toHaveLength(1);
      expect(armed[0]!.every((secret) => secret.some((byte) => byte !== 0))).toBe(true);
      await socket.close();
      vi.advanceTimersByTime(61_000);
      expect(armed[0]!.every((secret) => secret.every((byte) => byte === 0))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
