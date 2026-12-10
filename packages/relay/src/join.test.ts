import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { joinLookup, openJoin, sealJoin, type JoinPayload } from "./join";
import { readJoinCode, type JoinCode } from "./joinCode";
import { relayKey } from "./keys";
import { IV, SLOT, SPACE_KEY, golden } from "./testing/fixtures";
import { nativeHkdf, webRelayPlatform as web } from "./testing/platforms";

const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;
const LOOKUP = "AuOxJ_LI0J0sQmAs-UTcIcA30DBncEfFf_GTOL_gmco";
const SEALED_LABEL = "AcDBwsPExcbHyMnKy51mi9bb_KhSkfBHOKKaPR_XGIW5nBs7ruRio8ZTWsy2k4tVOQdJyjIi3105LGma6w";
const BLOB =
  "AdDR0tPU1dbX2Nna2yGAJFW9lf0x6cWMhPOLSXhHfbCZLYSjYiBZNtdEFgJTwHTxPx-bC9_Fxn-h7Hb0uBFHbA4bzbbxOjiYPlxLXByWoOOBKXjA9_Aik92F-dk98L2QuPdb4y3ZuQpQLnIuFPtCLbB_" +
  "HUO1ISRFU7LF1BNe6tTWGKMdnKKO6prwXkG7iEp2gKocQyOjRuKRcet7eq3fYeOh2Hh4hnOBaqDBlQfAuaGBdtH3G6gu6WgVSIV9AniUo_5WlXadyGJmf2xIXvvN8RM";
const PAYLOAD: JoinPayload = { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel: SEALED_LABEL };

describe("pairing by join code", () => {
  it("golden: the lookup is HKDF(code, \"join lookup\") as WebCrypto's HKDF makes it, base64url", async () => {
    expect(await joinLookup(web, CODE)).toBe(LOOKUP);
    const bits = await nativeHkdf(web.utf8Encode(CODE), web.utf8Encode("studium-autopilot relay v1"), web.utf8Encode("join lookup"), 32);
    expect(base64url(bits)).toBe(LOOKUP);
  });

  it("golden: the blob seals {space, key, slot, label} under HKDF(code, \"join wrap\") with the lookup as associated data", async () => {
    expect(await sealJoin(golden(web, IV.join), CODE, PAYLOAD)).toEqual({ kind: "sealed", lookup: LOOKUP, blob: BLOB });
    expect(await openJoin(web, CODE, BLOB)).toEqual({ kind: "ok", payload: PAYLOAD });
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const plain = await web.crypto.aesGcmDecrypt(wrap, IV.join, (fromBase64url(BLOB) as Uint8Array).subarray(13), web.utf8Encode(`studium-autopilot relay join v1\n${LOOKUP}`));
    expect(plain && web.utf8Decode(plain)).toBe(`{"space":"space-1","key":"${base64url(SPACE_KEY)}","slot":"slot-1","label":"${SEALED_LABEL}"}`);
  });

  it("opens with the code however it was typed, and with no other code", async () => {
    const typed = readJoinCode("k7q2m-9xh4t-3rw8b-zp6na");
    expect(typed.kind === "ok" && (await openJoin(web, typed.code, BLOB))).toEqual({ kind: "ok", payload: PAYLOAD });
    for (const other of ["K7Q2M9XH4T3RW8BZP6NB", "7KQ2M9XH4T3RW8BZP6NA", "00000000000000000000"]) {
      expect(await openJoin(web, other as JoinCode, BLOB), other).toEqual({ kind: "failed", reason: "auth" });
    }
  });

  it("one flipped bit anywhere → failed, in every byte of a join blob", async () => {
    const bytes = fromBase64url(BLOB) as Uint8Array;
    for (let at = 0; at < bytes.length; at++) {
      const changed = bytes.slice();
      changed[at] = (changed[at] as number) ^ (1 << at % 8);
      expect((await openJoin(web, CODE, base64url(changed))).kind, `byte ${at}`).toBe("failed");
    }
    expect(await openJoin(web, CODE, "%%")).toEqual({ kind: "failed", reason: "format" });
  });

  it("refuses a payload that isn't well-formed, sealing and opening", async () => {
    expect(await sealJoin(web, CODE, { ...PAYLOAD, space: "a.b" })).toEqual({ kind: "invalid", part: "space" });
    expect(await sealJoin(web, CODE, { ...PAYLOAD, spaceKey: new Uint8Array(31) })).toEqual({ kind: "invalid", part: "spaceKey" });
    expect(await sealJoin(web, CODE, { ...PAYLOAD, slot: "" })).toEqual({ kind: "invalid", part: "slot" });
    expect(await sealJoin(web, CODE, { ...PAYLOAD, sealedLabel: "AQID" })).toEqual({ kind: "invalid", part: "sealedLabel" });
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const aad = web.utf8Encode(`studium-autopilot relay join v1\n${LOOKUP}`);
    const key = base64url(SPACE_KEY);
    for (const json of [
      "[]",
      "not json",
      `{"space":"space-1","key":"${key}","slot":"slot-1"}`,
      `{"space":"space-1","key":"${key.slice(1)}","slot":"slot-1","label":"${SEALED_LABEL}"}`,
      // A new member doesn't stand in for a known one that is missing.
      `{"space":"space-1","key":"${key}","label":"${SEALED_LABEL}","slot2":"slot-1"}`,
      `{"space":7,"key":"${key}","slot":"slot-1","label":"${SEALED_LABEL}"}`,
    ]) {
      const blob = base64url(await sealBox(web, wrap, web.utf8Encode(json), aad));
      expect(await openJoin(web, CODE, blob), json).toEqual({ kind: "failed", reason: "payload" });
    }
  });

  it("opens a payload with members a later version adds, so older apps still join (P7)", async () => {
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const aad = web.utf8Encode(`studium-autopilot relay join v1\n${LOOKUP}`);
    const key = base64url(SPACE_KEY);
    for (const json of [
      `{"space":"space-1","key":"${key}","slot":"slot-1","label":"${SEALED_LABEL}","extra":1}`,
      `{"v":2,"space":"space-1","key":"${key}","slot":"slot-1","label":"${SEALED_LABEL}","device":{"kind":"android"},"names":["a"]}`,
    ]) {
      const blob = base64url(await sealBox(web, wrap, web.utf8Encode(json), aad));
      expect(await openJoin(web, CODE, blob), json).toEqual({ kind: "ok", payload: PAYLOAD });
    }
  });
});
