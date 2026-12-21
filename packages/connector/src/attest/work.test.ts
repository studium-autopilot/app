import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import { openAttester, openSwitch } from "./open";
import {
  expectedTries,
  leadingZeros,
  solveWork,
  WORK_SLICE,
  WORK_TRIES,
  workDone,
  workMessage,
  workSeed,
  workTermsOf,
} from "./work";

const platform = nodePlatform();
const CLIENT_DATA = "studium-autopilot relay space v1\nspace.open.1.mac\nhash-of-T";

/** The number of leading zero bits of SHA-256(seed ‖ part ‖ nonce), by the platform's own SHA-256. */
async function zerosOf(seed: Uint8Array, part: number, nonce: number): Promise<number> {
  const hash = await platform.crypto.sha256(workMessage(seed, part, nonce));
  let bits = 0;
  while (bits < 32 && leadingZeros(hash, bits + 1)) bits++;
  return bits;
}

describe("the open gate's proof of work", () => {
  it("is SHA-256 over the documented bytes: the seed of the label and client data, then the seed, the part and the nonce", async () => {
    const seed = await workSeed(platform, CLIENT_DATA);
    expect(seed).toEqual(
      await platform.crypto.sha256(platform.utf8Encode(`studium-autopilot open work v1\n${CLIENT_DATA}`)),
    );
    expect([...workMessage(seed, 3, 0x01020304).slice(32)]).toEqual([3, 1, 2, 3, 4]);
    expect(workMessage(seed, 3, 0x01020304).subarray(0, 32)).toEqual(seed);
  });

  it("the solver's own SHA-256 finds nonces the platform's SHA-256 accepts, the first that meets the bits for each part", async () => {
    for (const bits of [1, 6, 11]) {
      const terms = { bits, parts: 3 };
      const nonces = await solveWork(platform, `${CLIENT_DATA}${bits}`, terms, async () => undefined);
      expect(nonces).toHaveLength(3);
      expect(await workDone(platform, `${CLIENT_DATA}${bits}`, terms, nonces!)).toBe(true);
      const seed = await workSeed(platform, `${CLIENT_DATA}${bits}`);
      for (const [part, nonce] of nonces!.entries()) {
        expect(await zerosOf(seed, part, nonce)).toBeGreaterThanOrEqual(bits);
        // No earlier nonce meets them: the solver skips none, so its hash agrees with WebCrypto's on every try.
        for (let earlier = Math.max(0, nonce - 300); earlier < nonce; earlier++)
          expect(await zerosOf(seed, part, earlier)).toBeLessThan(bits);
      }
    }
  });

  it("refuses work over other client data and nonces for parts swapped (one bit short: the relay's open suite)", async () => {
    const terms = { bits: 8, parts: 2 };
    const nonces = (await solveWork(platform, CLIENT_DATA, terms, async () => undefined))!;
    expect(await workDone(platform, `${CLIENT_DATA}x`, terms, nonces)).toBe(false);
    expect(await workDone(platform, CLIENT_DATA, terms, [nonces[1]!, nonces[0]!])).toBe(false);
  });

  it("pauses between slices of tries, so the screen stays responsive", async () => {
    let pauses = 0;
    const nonces = await solveWork(platform, CLIENT_DATA, { bits: 16, parts: 1 }, async () => void pauses++);
    expect(pauses).toBe(Math.floor(nonces![0]! / WORK_SLICE));
  });

  it("takes terms within its limits only, from a challenge's answer and from a switch", () => {
    expect([workTermsOf({ bits: 16, parts: 8 }), workTermsOf({ bits: 6, parts: 2 })]).toEqual([
      { bits: 16, parts: 8 },
      { bits: 6, parts: 2 },
    ]);
    const tooMuch = [
      { bits: 17, parts: 8 },
      { bits: 18, parts: 8 },
      { bits: 20, parts: 1 },
      { bits: 30, parts: 16 },
    ];
    for (const value of [
      null,
      "18",
      { bits: 0, parts: 8 },
      { bits: 31, parts: 8 },
      { bits: 15, parts: 0 },
      { bits: 15, parts: 17 },
      { bits: 1.5, parts: 2 },
      ...tooMuch,
    ]) {
      expect(workTermsOf(value), JSON.stringify(value)).toBeNull();
    }
    expect([openSwitch(undefined), openSwitch("")]).toEqual([{ kind: "off" }, { kind: "off" }]);
    expect([openSwitch("15"), openSwitch("16x8"), openSwitch("19x1"), openSwitch("11"), openSwitch("12x4")]).toEqual([
      { kind: "on", terms: { bits: 15, parts: 8 } },
      { kind: "on", terms: { bits: 16, parts: 8 } },
      { kind: "on", terms: { bits: 19, parts: 1 } },
      { kind: "on", terms: { bits: 11, parts: 8 } },
      { kind: "on", terms: { bits: 12, parts: 4 } },
    ]);
    for (const text of ["on", "0", "31", "18x0", "18x17", " 18", "18 ", "18x", "x8", "018"])
      expect(openSwitch(text), text).toEqual({ kind: "invalid" });
    // Free (2 tries, a slip of `5` for `15`, just under 2^14) or past what a phone finishes in the challenge's 5 minutes.
    for (const text of ["1", "1x1", "5", "10", "13x1", "17", "20x1", "21x8", "25", "30x16"])
      expect(openSwitch(text), text).toEqual({ kind: "invalid" });
    expect([expectedTries({ bits: 11, parts: 8 }), expectedTries({ bits: 16, parts: 8 })]).toEqual([
      WORK_TRIES.min,
      WORK_TRIES.max,
    ]);
  });

  it("is checked by the open attester, which names its terms and tells a malformed proof from a short one", async () => {
    const terms = { bits: 6, parts: 2 };
    const attester = openAttester(platform, terms);
    expect([attester.kind, attester.terms]).toEqual(["open", { work: terms }]);
    const work = await solveWork(platform, CLIENT_DATA, terms, async () => undefined);
    expect(await attester.verify({ kind: "open", work }, CLIENT_DATA, 0)).toEqual({ ok: true });
    expect(await attester.verify({ kind: "open", work }, `${CLIENT_DATA}x`, 0)).toEqual({ ok: false, reason: "short" });
    for (const malformed of [undefined, "1,2", [1], [1, 2, 3], [1, -1], [1, 2 ** 32], [1, 0.5]]) {
      expect(
        await attester.verify({ kind: "open", work: malformed }, CLIENT_DATA, 0),
        JSON.stringify(malformed),
      ).toEqual({ ok: false, reason: "unreadable" });
    }
  });
});
