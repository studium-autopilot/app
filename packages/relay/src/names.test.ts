import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { isPathId, NAME_BYTES, openName, pathIdOf, sealName } from "./names";
import { FILE, IV, MONTH, golden, keysOf } from "./testing/fixtures";
import { counting, hex, nativeHmac, webRelayPlatform as web } from "./testing/platforms";

const keys = await keysOf(web);
const PATH_ID = "Lz0-DocbA2IfI-Wmt5_02A";
const SEALED_NAME =
  "AbCxsrO0tba3uLm6uz4ODYdCQuHK2FLaP8Grzheuj0ujrSnBAefqD2ai2qOBRV2RyYr-yhTLNRTpm0Sd-EVZCNbqrX59BSgxa9GmtUTovv0G41Pb5a8QUhop3-GN2sgj40TNAO3rydnpkoAjjQ4X" +
  "BZ0F3sCz9UwqWPFppWdw13gPT7ukFGQL4XKNV7yIcWOG9zcK4DxXBKVNu86j4bSyeFzXHrx5P9yKe6vLVe-2_YG6Ecle3XONwe3sZSWyOQYbRRbXftHqSvH_BqJ5wVKV8jkf0KyR9nkYFDyZfbxJ";
const aad = web.utf8Encode(`studium-autopilot relay name v1\n${FILE.space}\n${PATH_ID}`);
/** `path` as sealing pads it: zeros to NAME_BYTES (or another length). */
function padded(path: string | Uint8Array, length = NAME_BYTES): Uint8Array {
  const out = new Uint8Array(length);
  out.set(typeof path === "string" ? web.utf8Encode(path) : path);
  return out;
}

describe("pathIds and sealed names", () => {
  it("golden: the pathId is base64url of HMAC(K_path, \"<device>/<name>\")'s first 16 bytes, as WebCrypto's HMAC makes it", async () => {
    expect(await pathIdOf(web, keys, FILE.device, FILE.name)).toEqual({ kind: "ok", pathId: PATH_ID });
    const mac = await nativeHmac(keys.path, web.utf8Encode("d0abc123def45/state.json"));
    expect(base64url(mac.subarray(0, 16))).toBe(PATH_ID);
    expect(isPathId(PATH_ID)).toBe(true);
  });

  it("golden: the sealed name is 0x01 ‖ IV ‖ AES-256-GCM(K_name, path padded with zeros to 193 bytes) under the space and pathId", async () => {
    expect(await sealName(golden(web, IV.name), keys, FILE)).toEqual({ kind: "sealed", pathId: PATH_ID, sealedName: SEALED_NAME });
    expect(await openName(web, keys, FILE.space, PATH_ID, SEALED_NAME)).toEqual({ kind: "ok", device: FILE.device, name: FILE.name });
    const plain = await web.crypto.aesGcmDecrypt(keys.name, IV.name, (fromBase64url(SEALED_NAME) as Uint8Array).subarray(13), aad);
    expect(plain && hex(plain)).toBe(hex(padded("d0abc123def45/state.json")));
    expect(NAME_BYTES).toBe(193);
  });

  it("seals every name to the same length, so the server can't tell state.json from a month file (296 characters)", async () => {
    const longest = { space: FILE.space, device: "d".repeat(64), name: "n".repeat(128) };
    for (const ref of [FILE, MONTH, { ...MONTH, name: "learning-2027-01.jsonl" }, longest]) {
      const sealed = await sealName(web, keys, ref);
      expect(sealed.kind === "sealed" && sealed.sealedName.length, ref.name).toBe(296);
      if (sealed.kind === "sealed") expect(await openName(web, keys, ref.space, sealed.pathId, sealed.sealedName)).toEqual({ kind: "ok", device: ref.device, name: ref.name });
    }
    expect(SEALED_NAME.length).toBe(296);
  });

  it("names recomputed on list: a name that opens but belongs to another pathId is a mismatch", async () => {
    const month = await pathIdOf(web, keys, MONTH.device, MONTH.name);
    if (month.kind !== "ok") throw new Error("valid");
    // Only a holder of S can make this: the month file's path sealed under state.json's pathId.
    const swapped = base64url(await sealBox(web, keys.name, padded(`${MONTH.device}/${MONTH.name}`), aad));
    expect(await openName(web, keys, FILE.space, PATH_ID, swapped)).toEqual({ kind: "failed", reason: "mismatch" });
    expect(month.pathId).not.toBe(PATH_ID);
  });

  it("nothing opens as another space or pathId, or under another S", async () => {
    const other = await keysOf(web, counting(0x11, 32));
    const month = await pathIdOf(web, keys, MONTH.device, MONTH.name);
    expect(await openName(web, keys, "space-2", PATH_ID, SEALED_NAME)).toEqual({ kind: "failed", reason: "auth" });
    expect(month.kind === "ok" && (await openName(web, keys, FILE.space, month.pathId, SEALED_NAME))).toEqual({ kind: "failed", reason: "auth" });
    expect(await openName(web, other, FILE.space, PATH_ID, SEALED_NAME)).toEqual({ kind: "failed", reason: "auth" });
    expect(await pathIdOf(web, other, FILE.device, FILE.name)).not.toEqual({ kind: "ok", pathId: PATH_ID });
  });

  it("one flipped bit anywhere → failed, in every byte of a sealed name", async () => {
    const bytes = Uint8Array.from(atob(SEALED_NAME.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
    for (let at = 0; at < bytes.length; at++) {
      const changed = bytes.slice();
      changed[at] = (changed[at] as number) ^ (1 << at % 8);
      expect((await openName(web, keys, FILE.space, PATH_ID, base64url(changed))).kind, `byte ${at}`).toBe("failed");
    }
  });

  it("reads only well-formed pathIds and sealed names", async () => {
    // 22 characters whose spare bits aren't zero are a second spelling of 16 bytes, not a pathId.
    for (const bad of ["", "Lz0-DocbA2IfI-Wmt5_02", "Lz0-DocbA2IfI-Wmt5_02B", "Lz0-DocbA2IfI-Wmt5_02A=", "Lz0+DocbA2IfI-Wmt5_02A"]) expect(isPathId(bad), bad).toBe(false);
    expect(await openName(web, keys, FILE.space, "Lz0-DocbA2IfI-Wmt5_02B", SEALED_NAME)).toEqual({ kind: "failed", reason: "invalid-part" });
    expect(await openName(web, keys, "space/1", PATH_ID, SEALED_NAME)).toEqual({ kind: "failed", reason: "invalid-part" });
    expect(await openName(web, keys, FILE.space, PATH_ID, "not base64!")).toEqual({ kind: "failed", reason: "format" });
    expect(await openName(web, keys, FILE.space, PATH_ID, "AQ")).toEqual({ kind: "failed", reason: "format" });
    expect(await pathIdOf(web, keys, "d/1", FILE.name)).toEqual({ kind: "invalid", part: "device" });
    expect(await sealName(web, keys, { ...FILE, name: "a b" })).toEqual({ kind: "invalid", part: "name" });
  });

  it("refuses an opened path that isn't `<device>/<name>`", async () => {
    for (const path of ["state.json", "d1/a/b", "/state.json", "d1/"]) {
      const sealed = base64url(await sealBox(web, keys.name, padded(path), aad));
      expect(await openName(web, keys, FILE.space, PATH_ID, sealed), path).toEqual({ kind: "failed", reason: "format" });
    }
  });

  it("refuses padding sealing doesn't make: none, too short or long, a byte after the zeros, nothing before them", async () => {
    const path = web.utf8Encode(`${FILE.device}/${FILE.name}`);
    const late = padded(path);
    late[NAME_BYTES - 1] = 1;
    for (const [what, plain] of [
      ["no padding", path],
      ["one byte short", padded(path, NAME_BYTES - 1)],
      ["one byte long", padded(path, NAME_BYTES + 1)],
      ["a byte after the zeros", late],
      ["only zeros", new Uint8Array(NAME_BYTES)],
    ] as const) {
      const sealed = base64url(await sealBox(web, keys.name, plain, aad));
      expect(await openName(web, keys, FILE.space, PATH_ID, sealed), what).toEqual({ kind: "failed", reason: "format" });
    }
  });
});
