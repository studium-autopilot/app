import { claimJoin, createSpace, issueJoin, openCreation } from "@studium-autopilot/relay";
import { fakeAttest, fakeRelay } from "@studium-autopilot/relay/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { relayPlatformForTests as platform } from "../services/relay/testing/relayWorld";
import type { AppAttest } from "./appAttest";
import { appAttestProof } from "./appAttestProof";
import { relayHttp } from "./relayHttp";

describe("the iPhone's CreationProof", () => {
  it("is gate app-attest while App Attest is supported, its proof the one the gate takes", async () => {
    const fake = await fakeRelay({ attest: true });
    const creation = appAttestProof(platform, { supported: () => true, attest: fakeAttest }).creation();
    if (creation.kind !== "gate") throw new Error("no gate");
    expect(creation.gate.kind).toBe("app-attest");
    const http = relayHttp(fake.origin, (url, init) => fake.fetch(url, init as RequestInit));
    expect(await createSpace({ http, platform }, creation.gate)).toMatchObject({ kind: "created" });
  });

  it("falls back to open, once, where the server has App Attest off; where App Attest isn't supported, is open alone, asked each time", async () => {
    let supported = false;
    const attest: AppAttest = { supported: () => supported, attest: fakeAttest };
    const proof = appAttestProof(platform, attest, async () => undefined);
    const alone = proof.creation();
    expect(alone.kind === "gate" && [alone.gate.kind, alone.fallback]).toEqual(["open", undefined]);
    supported = true;
    const both = proof.creation();
    expect(both.kind === "gate" && [both.gate.kind, both.fallback?.kind]).toEqual(["app-attest", "open"]);
    // The fake without App Attest: its challenge answers gate_off, and the space comes through open.
    const fake = await fakeRelay();
    const asked: string[] = [];
    const http = relayHttp(fake.origin, (url, init) => {
      const body = JSON.parse(String(init.body)) as { kind?: string; proof?: { kind: string } };
      asked.push(`${url.slice(fake.origin.length)} ${body.kind ?? body.proof?.kind}`);
      return fake.fetch(url, init as RequestInit);
    });
    if (both.kind !== "gate") throw new Error("no gate");
    expect(await createSpace({ http, platform }, both.gate, both.fallback)).toMatchObject({ kind: "created" });
    expect(asked).toEqual(["/v1/sync/challenge app-attest", "/v1/sync/challenge open", "/v1/sync/space open"]);
    expect(await fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
  });

  describe("at a join", () => {
    afterEach(() => vi.useRealTimers());

    it("claims without its attestation once App Attest hasn't answered in 10 s: the join goes in, the space stays open", async () => {
      const fake = await fakeRelay({ attest: true });
      const http = relayHttp(fake.origin, (url, init) => fake.fetch(url, init as RequestInit));
      const made = await createSpace({ http, platform }, openCreation(platform, async () => undefined));
      if (made.kind !== "created") throw new Error(made.reason);
      const issued = await issueJoin({ http, platform }, made.space, "Windows-PC");
      if (issued.kind !== "code") throw new Error(issued.reason);
      // Apple's server unreachable: the native call never answers.
      let asked = 0;
      const silent = appAttestProof(platform, { supported: () => true, attest: () => (asked++, new Promise(() => undefined)) }).creation();
      if (silent.kind !== "gate") throw new Error("no gate");
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      let settled = false;
      const joining = claimJoin({ http, platform }, issued.code, silent.gate).finally(() => void (settled = true));
      /** Real turns of the event loop (the fake relay's work) until `done`, for at most `ms` of real time. */
      const until = async (done: () => boolean, ms: number) => {
        const end = performance.now() + ms;
        while (!done() && performance.now() < end) await new Promise((resolve) => setImmediate(resolve));
      };
      await until(() => asked > 0, 10_000);
      expect(asked).toBe(1);
      await vi.advanceTimersByTimeAsync(9_999);
      await until(() => settled, 500);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await until(() => settled, 10_000);
      expect(settled).toBe(true);
      expect(await joining).toMatchObject({ kind: "joined" });
      expect(await fake.rows("SELECT class, devices FROM relay_space")).toEqual([{ class: "open", devices: 2 }]);
    });
  });
});
