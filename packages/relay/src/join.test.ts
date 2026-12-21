import { base64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { joinLookup, openJoin, sealJoin, type JoinPayload } from "./join";
import { formatJoinCode, newJoinCode, readJoinCode, type JoinCode } from "./joinCode";
import { relayKey } from "./keys";
import { IV, SLOT, SPACE_KEY, golden } from "./testing/fixtures";
import { counting, scriptedRandom, webRelayPlatform as web } from "./testing/platforms";

const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;
const LOOKUP = "AuOxJ_LI0J0sQmAs-UTcIcA30DBncEfFf_GTOL_gmco";
const SEALED_LABEL = "AcDBwsPExcbHyMnKy51mi9bb_KhSkfBHOKKaPR_XGIW5nBs7ruRio8ZTWsy2k4tVOQdJyjIi3105LGma6w";
const BLOB =
  "AdDR0tPU1dbX2Nna2yGAJFW9lf0x6cWMhPOLSXhHfbCZLYSjYiBZNtdEFgJTwHTxPx-bC9_Fxn-h7Hb0uBFHbA4bzbbxOjiYPlxLXByWoOOBKXjA9_Aik92F-dk98L2QuPdb4y3ZuQpQLnIuFPtCLbB_" +
  "HUO1ISRFU7LF1BNe6tTWGKMdnKKO6prwXkG7iEp2gKocQyOjRuKRcet7eq3fYeOh2Hh4hnOBaqDBlQfAuaGBdtH3G6gu6WgVSIV9AniUo_5WlXadyGJmf2xIXvvN8RM";
const PAYLOAD: JoinPayload = { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel: SEALED_LABEL };

describe("pairing by join code", () => {
  it("golden: derives lookup and seals/opens join blob byte for byte; normalises typed codes", async () => {
    expect(newJoinCode(scriptedRandom(web, counting(0x37, 13)))).toBe("6WW3JEHV7GYKWFT08514");
    expect(formatJoinCode(CODE)).toBe("K7Q2M 9XH4T 3RW8B ZP6NA");
    expect(readJoinCode("k7q2m-9xh4t-3rw8b-zp6na")).toEqual({ kind: "ok", code: CODE });
    expect(readJoinCode("o0OoI iLl12 34567 89abc")).toEqual({ kind: "ok", code: "00001111123456789ABC" });
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6NU")).toEqual({ kind: "invalid", reason: "character" });
    expect(readJoinCode("short")).toEqual({ kind: "invalid", reason: "length" });
    expect(await joinLookup(web, CODE)).toBe(LOOKUP);
    expect(await sealJoin(golden(web, IV.join), CODE, PAYLOAD)).toEqual({ kind: "sealed", lookup: LOOKUP, blob: BLOB });
    expect(await openJoin(web, CODE, BLOB)).toEqual({ kind: "ok", payload: PAYLOAD });
  });

  it("refuses wrong code or bad payloads, and accepts forward-compatible extra fields (P7)", async () => {
    expect(await openJoin(web, "K7Q2M9XH4T3RW8BZP6NB" as JoinCode, BLOB)).toEqual({ kind: "failed", reason: "auth" });
    expect(await openJoin(web, CODE, "%%")).toEqual({ kind: "failed", reason: "format" });
    expect(await sealJoin(web, CODE, { ...PAYLOAD, spaceKey: new Uint8Array(31) })).toEqual({
      kind: "invalid",
      part: "spaceKey",
    });
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const aad = web.utf8Encode(`studium-autopilot relay join v1\n${LOOKUP}`);
    const key = base64url(SPACE_KEY);
    const bad = base64url(await sealBox(web, wrap, web.utf8Encode(`{"space":"space-1","key":"${key}"}`), aad));
    expect(await openJoin(web, CODE, bad)).toEqual({ kind: "failed", reason: "payload" });
    const extra = base64url(
      await sealBox(
        web,
        wrap,
        web.utf8Encode(`{"space":"space-1","key":"${key}","slot":"slot-1","label":"${SEALED_LABEL}","extra":1}`),
        aad,
      ),
    );
    expect(await openJoin(web, CODE, extra)).toEqual({ kind: "ok", payload: PAYLOAD });
  });
});
