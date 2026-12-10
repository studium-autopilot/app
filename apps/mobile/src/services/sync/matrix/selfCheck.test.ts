/**
 * The cross-platform matrix, one device whose platform seals or opens a format unlike the other kinds' (the design's §5.16,
 * U-selfcheck). Such a device opens its own bytes, so nothing but the self-check finds it: its relay is `unavailable` and its
 * setup and join answer `unsupported` before anything is sent, so it writes no file the others can't read and moves no mark, and
 * the others converge without it. With the app's trim, Android 9's expo-crypto passes and syncs like any other.
 */
import { describe, expect, it } from "vitest";
import { BROKEN_PLATFORMS, cutToLength, zerosAppended } from "@studium-autopilot/relay/testing";
import { joinRelay, setUpRelay } from "../../relay/setup";
import * as study from "../../studyActions";
import { relayPlatformForTests } from "../../relay/testing/relayWorld";
import { converge, edit, listDocuments, todos } from "./testing/converge";
import { fleet, type Device, type Fleet } from "./testing/fleet";
import { gather } from "./testing/scenario";

/** A to-do the broken device adds: a change of its own it would upload. */
const OWN_TODO = "Nur auf diesem Gerät";

/** Runs `body` on a new fleet and closes it. */
async function within<T>(body: (f: Fleet) => Promise<T>): Promise<T> {
  const f = await fleet();
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

const sentBy = (f: Fleet, device: Device) => f.world.sent.filter((request) => request.device === device.env);
/** The relay's marks: everything its device value keeps but the problem. */
const marks = (device: Device) => ({ ...device.rt.device.relay, problem: null });

describe("a device whose platform differs from the other kinds'", () => {
  for (const [name, broken, step] of BROKEN_PLATFORMS) {
    it(`${name}: setup and join answer unsupported, a member holding S sends nothing and moves no mark, the log names the step`, async () => {
      await within(async (f) => {
        await gather(f, ["iphone-both", "android"]);
        const phone = f.devices[0]!;
        const platform = broken(relayPlatformForTests);

        const creator = await f.add("iphone-both", { name: "iPhone (broken)", platform });
        expect(await setUpRelay(creator.rt, "iPhone"), "setup through App Attest").toEqual({ kind: "failed", reason: "unsupported" });
        expect(creator.rt.deps.relaySetup?.canCreate()).toBe(false);

        const joiner = await f.add("android", { name: "Android (broken)", platform });
        const code = await phone.rt.deps.relaySetup?.issueCode("iPhone");
        if (code?.kind !== "code") throw new Error("the iPhone shows a code");
        expect(await joinRelay(joiner.rt, code.code, "Android"), "join by code").toEqual({ kind: "failed", reason: "unsupported" });

        const member = await f.add("android", { name: "Android 3 (broken)", platform });
        await f.admit(member, phone);
        await study.addTodo(member.rt, { text: OWN_TODO });
        const before = marks(member);
        expect(await member.sync()).toEqual({ relay: { kind: "unavailable" } });
        expect(member.rt.device.relay.problem).toBe("unavailable");
        expect(marks(member), "the member's marks").toEqual(before);

        for (const device of [creator, joiner, member]) {
          expect(sentBy(f, device), `what ${device.name} sent`).toEqual([]);
          expect(device.relayLog, `what ${device.name} logged`).toEqual([`relay self-check failed: ${step}`]);
        }
        for (const device of [creator, joiner]) expect(device.rt.device.relay.on, `${device.name}'s relay switch`).toBe(false);
      });
    });
  }

  it("case 16: one device with a broken platform is unavailable, sends nothing and moves no mark; the others converge", async () => {
    await within(async (f) => {
      // With the iCloud-only iPad (A111): its ratings reach the relay's devices by carrying, the broken device's nothing.
      await gather(f, ["iphone-both", "ipad-icloud", "windows", "android"]);
      const phone = f.devices[0]!;
      const broken = await f.add("android", { platform: zerosAppended(relayPlatformForTests) });
      await f.admit(broken, phone);
      const before = marks(broken);
      await study.addTodo(broken.rt, { text: OWN_TODO });
      for (const [at, device] of f.devices.entries()) if (device !== broken) await edit(device, at);

      const end = await converge(f);
      expect(end.outcomes.get(broken.name)).toEqual({ relay: { kind: "unavailable" } });
      expect(marks(broken), "the broken device's marks").toEqual(before);
      expect(sentBy(f, broken), "what the broken device sent").toEqual([]);
      expect(broken.relayLog).toEqual(["relay self-check failed: file"]);
      const others = f.devices.filter((device) => device !== broken);
      for (const device of others) {
        expect(end.held.get(device.name), `${device.name} holds what the iPhone holds`).toEqual(end.held.get(phone.name));
        expect(todos(device), `${device.name} holds nothing of the broken device's`).not.toContain(OWN_TODO);
        expect(device.relayLog.every((line) => line === "relay self-check ok"), `${device.name}'s log`).toBe(true);
      }
    });
  });

  it("Android 9's 16 zero bytes cut to the plaintext's length: the device joins by code and converges with the rest", async () => {
    await within(async (f) => {
      await gather(f, ["iphone-both", "windows"]);
      const phone = f.devices[0]!;
      const android = await f.add("android", { platform: cutToLength(zerosAppended(relayPlatformForTests)) });
      await listDocuments(android);
      await f.join(android, phone);
      await android.sync();
      await edit(android, 2);
      const end = await converge(f);
      for (const device of f.devices) expect(end.held.get(device.name), `${device.name} holds what the iPhone holds`).toEqual(end.held.get(phone.name));
      expect(android.relayLog).toEqual(["relay self-check ok"]);
      expect(sentBy(f, android).some((request) => request.method === "PUT"), "the Android's uploads").toBe(true);
    });
  });
});
