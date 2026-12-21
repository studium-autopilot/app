import { base64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { isPathId, NAME_BYTES, openName, pathIdOf, sealName } from "./names";
import { FILE, IV, MONTH, golden, keysOf } from "./testing/fixtures";
import { counting, webRelayPlatform as web } from "./testing/platforms";

const keys = await keysOf(web);
const PATH_ID = "Lz0-DocbA2IfI-Wmt5_02A";
const SEALED_NAME =
  "AbCxsrO0tba3uLm6uz4ODYdCQuHK2FLaP8Grzheuj0ujrSnBAefqD2ai2qOBRV2RyYr-yhTLNRTpm0Sd-EVZCNbqrX59BSgxa9GmtUTovv0G41Pb5a8QUhop3-GN2sgj40TNAO3rydnpkoAjjQ4X" +
  "BZ0F3sCz9UwqWPFppWdw13gPT7ukFGQL4XKNV7yIcWOG9zcK4DxXBKVNu86j4bSyeFzXHrx5P9yKe6vLVe-2_YG6Ecle3XONwe3sZSWyOQYbRRbXftHqSvH_BqJ5wVKV8jkf0KyR9nkYFDyZfbxJ";

describe("pathIds and sealed names", () => {
  it("golden: produces fixed-length 296-char sealed names and deterministic pathId", async () => {
    expect(await pathIdOf(web, keys, FILE.device, FILE.name)).toEqual({ kind: "ok", pathId: PATH_ID });
    expect(await sealName(golden(web, IV.name), keys, FILE)).toEqual({
      kind: "sealed",
      pathId: PATH_ID,
      sealedName: SEALED_NAME,
    });
    expect(await openName(web, keys, FILE.space, PATH_ID, SEALED_NAME)).toEqual({
      kind: "ok",
      device: FILE.device,
      name: FILE.name,
    });
    const month = await sealName(web, keys, MONTH);
    expect(month.kind === "sealed" && month.sealedName.length).toBe(296);
  });

  it("refuses pathId mismatch, cross-space/key opens, and non-canonical pathIds or padding", async () => {
    const aad = web.utf8Encode(`studium-autopilot relay name v1\n${FILE.space}\n${PATH_ID}`);
    const swappedPlain = new Uint8Array(NAME_BYTES);
    swappedPlain.set(web.utf8Encode(`${MONTH.device}/${MONTH.name}`));
    const swapped = base64url(await sealBox(web, keys.name, swappedPlain, aad));
    expect(await openName(web, keys, FILE.space, PATH_ID, swapped)).toEqual({ kind: "failed", reason: "mismatch" });

    const other = await keysOf(web, counting(0x11, 32));
    expect(await openName(web, keys, "space-2", PATH_ID, SEALED_NAME)).toEqual({ kind: "failed", reason: "auth" });
    expect(await openName(web, other, FILE.space, PATH_ID, SEALED_NAME)).toEqual({ kind: "failed", reason: "auth" });
    expect([isPathId(PATH_ID), isPathId("Lz0-DocbA2IfI-Wmt5_02B"), isPathId("not-a-path")]).toEqual([
      true,
      false,
      false,
    ]);
    expect(await openName(web, keys, FILE.space, PATH_ID, "not base64!")).toEqual({ kind: "failed", reason: "format" });
    expect(await pathIdOf(web, keys, "d/1", FILE.name)).toEqual({ kind: "invalid", part: "device" });
  });
});
