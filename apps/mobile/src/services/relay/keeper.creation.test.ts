/**
 * The keeper starts a space only through the `CreationProof` it is given: with a kind it has never heard of (`pebble`, a test
 * kind whose gate is the only one the fake has on), the proof the provider made is the one the server gets, and a device whose
 * provider can't start a space asks nothing and answers the provider's reason. Where the provider's first gate is unsupported on
 * the device, off on the server or refused there, the keeper moves to its fallback (`open`) once, with one more challenge: never
 * twice, never back, and not for any other failure.
 */
import { base64url } from "@studium-autopilot/connector/client";
import { noCreation, openCreation, type Creation, type CreationGate, type CreationProof, type Proof } from "@studium-autopilot/relay";
import { openGate, type SpaceGate } from "@studium-autopilot/relay/server";
import { fakeRelay, TEST_OPEN, type FakeRelay } from "@studium-autopilot/relay/testing";
import { describe, expect, it } from "vitest";
import { memorySecretStore } from "../../native/credentials";
import { relayHttp } from "../../native/relayHttp";
import { relayKeeper, type RelayKeeper } from "./keeper";
import { relayKeychain } from "./keychain";
import { relayPlatformForTests as platform } from "./testing/relayWorld";

/** A test kind's seal: the hash of the client data (the challenge and the hash of T), which only the device that holds T can make. */
const pebbleSeal = async (clientData: string) => base64url(await platform.crypto.sha256(platform.utf8Encode(`pebble\n${clientData}`)));
/** The challenge a client data names: its second line. */
const challengeIn = (clientData: string) => clientData.split("\n")[1] ?? "";

/** The server's side of the test kind, standing in for a gate a later kind brings. */
const pebbleGate: SpaceGate = {
  kind: "pebble",
  verify: async ({ clientData, proof }) => (proof.seal === (await pebbleSeal(clientData)) ? { ok: true, class: "attested" } : { ok: false, reason: "seal" }),
};

/** The device's side of the test kind: every proof it made, and whether it can now. */
function pebbleProof(options: { can?: () => boolean; prove?: (clientData: string) => Promise<Proof> } = {}) {
  const made: { challenge: string; proof: Record<string, unknown> }[] = [];
  const prove =
    options.prove ??
    (async (clientData: string): Promise<Proof> => {
      const proof = { kind: "pebble", seal: await pebbleSeal(clientData) };
      made.push({ challenge: challengeIn(clientData), proof });
      return { kind: "proof", proof };
    });
  const provider: CreationProof = {
    creation: (): Creation => ((options.can ?? (() => true))() ? { kind: "gate", gate: { kind: "pebble", prove } } : { kind: "unavailable", reason: "unsupported" }),
  };
  return { provider, made };
}

interface Device {
  keeper: RelayKeeper;
  secrets: ReturnType<typeof memorySecretStore>;
  /** Each request the device sent: its path below `/v1/sync/` and its JSON body. */
  sent: { path: string; body: unknown }[];
}

function device(fake: FakeRelay, creation: CreationProof): Device {
  const secrets = memorySecretStore();
  const sent: Device["sent"] = [];
  const http = relayHttp(fake.origin, async (url, init) => {
    sent.push({ path: url.slice(`${fake.origin}/v1/sync/`.length), body: typeof init.body === "string" ? JSON.parse(init.body) : null });
    return fake.fetch(url, init as RequestInit);
  });
  const keeper = relayKeeper({ http, platform, secrets, clock: { now: () => fake.now() }, creation, onError: (error) => expect.fail(String(error)) });
  return { keeper, secrets, sent };
}

/** The fake with only the test kind's gate on: no App Attest, no invite. */
const pebbleRelay = () => fakeRelay({ gates: [pebbleGate] });

describe("the keeper starts a space through its CreationProof", () => {
  it("with a kind it doesn't know: the challenge for the provider's kind, the provider's proof as the server got it, the space kept", async () => {
    const fake = await pebbleRelay();
    const { provider, made } = pebbleProof();
    const pixel = device(fake, provider);

    expect(pixel.keeper.canCreate()).toBe(true);
    expect(await pixel.keeper.create("Pixel", false)).toEqual({ kind: "created" });

    expect(pixel.sent[0]).toEqual({ path: "challenge", body: { kind: "pebble" } });
    const space = pixel.sent.find((request) => request.path === "space")?.body as { challenge: string; proof: unknown };
    expect(made).toEqual([{ challenge: space.challenge, proof: space.proof }]);
    const held = await relayKeychain(pixel.secrets).space();
    expect(held).not.toBeNull();
    const listed = await pixel.keeper.members(null);
    expect(listed).toMatchObject({ kind: "members", members: [{ slot: held?.slot, self: true, label: "Pixel" }] });
  });

  it("a provider that can't: canCreate says so, create answers its reason, and nothing is sent or kept", async () => {
    const fake = await pebbleRelay();
    let asked = 0;
    const cannot = noCreation("unsupported");
    const pc = device(fake, { creation: () => (asked++, cannot.creation()) });

    expect(pc.keeper.canCreate()).toBe(false);
    expect(await pc.keeper.create("Windows-PC", false)).toEqual({ kind: "failed", reason: "unsupported" });
    expect(asked).toBe(2);
    expect(pc.sent).toEqual([]);
    expect(await relayKeychain(pc.secrets).space()).toBeNull();
  });

  it("asks the provider at each step: a device that loses its gate can't start a space from then on", async () => {
    const fake = await pebbleRelay();
    let can = true;
    const phone = device(fake, pebbleProof({ can: () => can }).provider);
    expect(phone.keeper.canCreate()).toBe(true);
    can = false;
    expect(phone.keeper.canCreate()).toBe(false);
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: "unsupported" });
    expect(phone.sent).toEqual([]);
  });

  it("a proof the provider can't give after all: its failure as the app words it, no space on the server or the device", async () => {
    for (const [reason, failure] of [
      ["gate-unsupported", "unsupported"],
      ["gate-failed", "other-attest"],
    ] as const) {
      const fake = await pebbleRelay();
      const phone = device(fake, pebbleProof({ prove: async () => ({ kind: "failed", reason }) }).provider);
      expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: failure });
      expect(phone.sent.map((request) => request.path)).toEqual(["challenge"]);
      expect(await relayKeychain(phone.secrets).space()).toBeNull();
      expect(await fake.rows("SELECT id FROM relay_space")).toEqual([]);
    }
  });

  it("a proof the gate refuses is the server's refusal, not a space", async () => {
    const fake = await pebbleRelay();
    const forged = pebbleProof({ prove: async () => ({ kind: "proof", proof: { kind: "pebble", seal: "forged" } }) });
    const phone = device(fake, forged.provider);
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: "proof-refused" });
    expect(await relayKeychain(phone.secrets).space()).toBeNull();
  });
});

describe("the keeper falls back to open once", () => {
  const open: CreationGate = openCreation(platform, async () => undefined);
  /** The test kind first, `open` after it: as an iPhone's App Attest and then `open`. */
  const withFallback = (pebble: CreationGate): CreationProof => ({ creation: () => ({ kind: "gate", gate: pebble, fallback: open }) });
  const pebble = pebbleProof().provider.creation() as Extract<Creation, { kind: "gate" }>;
  /** What the device asked, as `<path> <kind>`. */
  const asked = (phone: Device) =>
    phone.sent.map(({ path, body }) => `${path} ${(body as { kind?: string; proof?: { kind?: string } }).kind ?? (body as { proof?: { kind?: string } }).proof?.kind}`);
  const both = () => fakeRelay({ gates: [pebbleGate, openGate({ platform, terms: TEST_OPEN })] });

  it("where the first gate can't give its proof on this device (gate-unsupported)", async () => {
    const fake = await both();
    const phone = device(fake, withFallback({ kind: "pebble", prove: async () => ({ kind: "failed", reason: "gate-unsupported" }) }));
    expect(await phone.keeper.create("Mac", false)).toEqual({ kind: "created" });
    expect(asked(phone).slice(0, 3)).toEqual(["challenge pebble", "challenge open", "space open"]);
    expect(await fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
  });

  it("where the server has the first gate off (gate_off)", async () => {
    const fake = await fakeRelay({ gates: [openGate({ platform, terms: TEST_OPEN })] });
    const phone = device(fake, withFallback(pebble.gate));
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "created" });
    expect(asked(phone).slice(0, 3)).toEqual(["challenge pebble", "challenge open", "space open"]);
  });

  it("where the server refuses the first gate's proof (proof_refused)", async () => {
    const fake = await both();
    const phone = device(fake, withFallback({ kind: "pebble", prove: async () => ({ kind: "proof", proof: { kind: "pebble", seal: "forged" } }) }));
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "created" });
    expect(asked(phone).slice(0, 4)).toEqual(["challenge pebble", "space pebble", "challenge open", "space open"]);
  });

  it("never twice, never back: the fallback's own refusal ends the step, after exactly one more challenge", async () => {
    const fake = await fakeRelay({ gates: [] });
    const phone = device(fake, withFallback(pebble.gate));
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: "gate-off" });
    expect(asked(phone)).toEqual(["challenge pebble", "challenge open"]);
    expect(await relayKeychain(phone.secrets).space()).toBeNull();
  });

  it("not for any other failure: its attestation not answering, the relay full or offline end the step at the first gate", async () => {
    const flaky = await both();
    const phone = device(flaky, withFallback({ kind: "pebble", prove: async () => ({ kind: "failed", reason: "gate-failed" }) }));
    expect(await phone.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: "other-attest" });
    expect(asked(phone)).toEqual(["challenge pebble"]);

    const full = await both();
    await full.rows("INSERT INTO relay_day (day, creations) VALUES (?1, 50)", new Date(full.now()).toISOString().slice(0, 10));
    const late = device(full, withFallback(pebble.gate));
    expect(await late.keeper.create("iPhone", false)).toEqual({ kind: "failed", reason: "new-devices" });
    expect(asked(late)).toEqual(["challenge pebble", "space pebble"]);
  });
});

describe("open on the device", () => {
  it("refuses work past what a phone finishes within its challenge (WORK_TRIES), without a try; takes the most it allows", async () => {
    let pauses = 0;
    const only: CreationProof = { creation: () => ({ kind: "gate", gate: openCreation(platform, async () => void pauses++) }) };
    const heavy = await fakeRelay({ gates: [openGate({ platform, terms: { bits: 17, parts: 8 } })] });
    const phone = device(heavy, only);
    expect(await phone.keeper.create("Pixel", false)).toEqual({ kind: "failed", reason: "work" });
    expect([phone.sent.map((request) => request.path), pauses]).toEqual([["challenge"], 0]);
    const most = await fakeRelay({ gates: [openGate({ platform, terms: { bits: 16, parts: 8 } })] });
    expect(await device(most, only).keeper.create("Pixel", false)).toEqual({ kind: "created" });
  }, 60_000);
});
