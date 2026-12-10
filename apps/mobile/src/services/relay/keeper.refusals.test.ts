/**
 * Every refusal that ends starting a space, from the fake relay's own answers (the server itself on sql.js) or from the gate on
 * this device, reaches the student as a sentence that names its cause: two causes on one sentence fail here, and so does Apple
 * named to a device that didn't use App Attest (docs/relay.md › Creating a space; `failure.ts`).
 */
import { base64url } from "@studium-autopilot/connector/client";
import { appAttestCreation, openCreation, type CreationGate, type CreationProof } from "@studium-autopilot/relay";
import { openGate, type SpaceGate } from "@studium-autopilot/relay/server";
import { fakeRelay, TEST_OPEN, type FakeRelay } from "@studium-autopilot/relay/testing";
import { describe, expect, it } from "vitest";
import { memorySecretStore } from "../../native/credentials";
import { relayHttp } from "../../native/relayHttp";
import { RELAY_FAILURE_TEXT } from "../../screens/settings/relayText";
import { relayKeeper, type CreateOutcome, type RelayFailure } from "./keeper";
import { relayPlatformForTests as platform } from "./testing/relayWorld";

const seal = async (clientData: string) => base64url(await platform.crypto.sha256(platform.utf8Encode(`pebble\n${clientData}`)));
/** A test kind of attestation: its seal is the hash of the client data. */
const pebbleGate: SpaceGate = {
  kind: "pebble",
  verify: async ({ clientData, proof }) => (proof.seal === (await seal(clientData)) ? { ok: true, class: "attested" } : { ok: false, reason: "seal" }),
};
const pebble = (prove?: CreationGate["prove"]): CreationGate => ({
  kind: "pebble",
  prove: prove ?? (async (clientData) => ({ kind: "proof", proof: { kind: "pebble", seal: await seal(clientData) } })),
});
const only = (gate: CreationGate): CreationProof => ({ creation: () => ({ kind: "gate", gate }) });
const open = openCreation(platform, async () => undefined);
const utcDay = (fake: FakeRelay) => new Date(fake.now()).toISOString().slice(0, 10);

/** `creation` starting a space on `fake` `times` times; `replay`: every challenge after the first is the first one again. */
async function create(fake: FakeRelay, creation: CreationProof, times = 1, replay = false): Promise<CreateOutcome> {
  let first: string | null = null;
  const http = relayHttp(fake.origin, async (url, init) => {
    const answer = await fake.fetch(url, init as RequestInit);
    if (!replay || !url.endsWith("/challenge")) return answer;
    first ??= await answer.text();
    return new Response(first, { status: 200, headers: { "content-type": "application/json" } });
  });
  const keeper = relayKeeper({ http, platform, secrets: memorySecretStore(), clock: { now: () => fake.now() }, creation, onError: (error) => expect.fail(String(error)) });
  let outcome: CreateOutcome = { kind: "created" };
  for (let i = 0; i < times; i++) outcome = await keeper.create("Gerät", false);
  return outcome;
}

const reasonOf = (outcome: CreateOutcome): RelayFailure | "ok" => (outcome.kind === "failed" ? outcome.reason : "ok");

/** Each cause, what makes it on the fake, and the reason the app must name. */
const CAUSES: { cause: string; reason: RelayFailure; appAttest?: true; run: () => Promise<CreateOutcome> }[] = [
  {
    cause: "the open gate's pool full (503 open_full)",
    reason: "open-full",
    run: async () => {
      const fake = await fakeRelay();
      await fake.rows("INSERT INTO relay_day (day, open_creations) VALUES (?1, 20)", utcDay(fake));
      return create(fake, only(open));
    },
  },
  {
    cause: "the relay's own creations of the day (503 relay_full)",
    reason: "new-devices",
    run: async () => {
      const fake = await fakeRelay({ gates: [pebbleGate] });
      await fake.rows("INSERT INTO relay_day (day, creations) VALUES (?1, 50)", utcDay(fake));
      return create(fake, only(pebble()));
    },
  },
  { cause: "the gate switched off (403 gate_off)", reason: "gate-off", run: async () => create(await fakeRelay({ gates: [] }), only(open)) },
  {
    cause: "the proof refused (403 proof_refused)",
    reason: "proof-refused",
    run: async () => create(await fakeRelay({ gates: [pebbleGate] }), only(pebble(async () => ({ kind: "proof", proof: { kind: "pebble", seal: "forged" } })))),
  },
  {
    cause: "the challenge run out while the proof was made (403 challenge_expired)",
    reason: "challenge-expired",
    run: async () => {
      const fake = await fakeRelay({ gates: [pebbleGate] });
      const slow = pebble(async (clientData) => (fake.advance(6 * 60_000), { kind: "proof", proof: { kind: "pebble", seal: await seal(clientData) } }));
      return create(fake, only(slow));
    },
  },
  {
    cause: "the challenge used before (409 challenge_used)",
    reason: "challenge-used",
    run: async () => create(await fakeRelay({ gates: [pebbleGate] }), only(pebble()), 2, true),
  },
  {
    cause: "App Attest not answering on the device",
    reason: "attest",
    appAttest: true,
    run: async () => create(await fakeRelay({ attest: true }), only(appAttestCreation(platform, async () => ({ kind: "unavailable" })))),
  },
  {
    cause: "another attestation kind failing on the device",
    reason: "other-attest",
    run: async () => create(await fakeRelay({ gates: [pebbleGate] }), only(pebble(async () => ({ kind: "failed", reason: "gate-failed" })))),
  },
  {
    cause: "work past what a phone does in time, refused on the device",
    reason: "work",
    run: async () => create(await fakeRelay({ gates: [openGate({ platform, terms: { bits: 17, parts: 8 } })] }), only(open)),
  },
  {
    cause: "a gate this device can't give",
    reason: "unsupported",
    run: async () => create(await fakeRelay({ gates: [pebbleGate] }), only(pebble(async () => ({ kind: "failed", reason: "gate-unsupported" })))),
  },
];

describe("a refused start names its cause", () => {
  for (const { cause, reason, run } of CAUSES) {
    it(`${cause}: ${reason}`, async () => expect(reasonOf(await run())).toBe(reason));
  }

  it("the fallback's own failure is the fallback's: App Attest off on the server, then work the device won't do, is work", async () => {
    const fake = await fakeRelay({ gates: [openGate({ platform, terms: { bits: 17, parts: 8 } })] });
    const attested = appAttestCreation(platform, async () => expect.fail("App Attest asked while its gate is off"));
    expect(reasonOf(await create(fake, { creation: () => ({ kind: "gate", gate: attested, fallback: open }) }))).toBe("work");
  });

  it("App Attest moving on to open, then open's pool full, is the pool's, not Apple's", async () => {
    const fake = await fakeRelay({ gates: [openGate({ platform, terms: TEST_OPEN })] });
    await fake.rows("INSERT INTO relay_day (day, open_creations) VALUES (?1, 20)", utcDay(fake));
    const attested = appAttestCreation(platform, async () => ({ kind: "unsupported" }));
    expect(reasonOf(await create(fake, { creation: () => ({ kind: "gate", gate: attested, fallback: open }) }))).toBe("open-full");
  });

  it("no two causes on one sentence, and only App Attest's names Apple, an iPhone or an iPad", () => {
    const sentences = CAUSES.map(({ reason }) => RELAY_FAILURE_TEXT[reason]);
    expect(new Set(sentences).size).toBe(CAUSES.length);
    for (const { cause, reason, appAttest } of CAUSES) {
      expect(/Apple|iPhone|iPad/.test(RELAY_FAILURE_TEXT[reason]), cause).toBe(appAttest === true);
    }
  });
});
