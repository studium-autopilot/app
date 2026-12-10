import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { LABEL_BYTES, openLabel, sealLabel } from "./labels";
import { IV, SLOT, golden, keysOf } from "./testing/fixtures";
import { counting, webRelayPlatform as web } from "./testing/platforms";

const keys = await keysOf(web);
const SEALED_LABEL = "AcDBwsPExcbHyMnKy51mi9bb_KhSkfBHOKKaPR_XGIW5nBs7ruRio8ZTWsy2k4tVOQdJyjIi3105LGma6w";
const aad = web.utf8Encode(`studium-autopilot relay label v1\n${SLOT.space}\n${SLOT.slot}`);

describe("device labels", () => {
  it("golden: the label padded with zeros to 32 bytes, sealed under K_label for its space and slot, base64url", async () => {
    expect(await sealLabel(golden(web, IV.label), keys, SLOT, "iPhone")).toEqual({ kind: "sealed", sealedLabel: SEALED_LABEL });
    expect(await openLabel(web, keys, SLOT, SEALED_LABEL)).toEqual({ kind: "ok", label: "iPhone" });
    const plain = await web.crypto.aesGcmDecrypt(keys.label, IV.label, (fromBase64url(SEALED_LABEL) as Uint8Array).subarray(13), aad);
    expect(plain).toEqual(Uint8Array.from([...web.utf8Encode("iPhone"), ...new Uint8Array(26)]));
  });

  it("seals every label to the same length, so the server can't tell an iPhone from a PC", async () => {
    for (const label of ["iPad", "Windows-PC", "Android", "Gerät mit Ü", "x".repeat(LABEL_BYTES)]) {
      const sealed = await sealLabel(web, keys, SLOT, label);
      expect(sealed.kind === "sealed" && sealed.sealedLabel.length, label).toBe(SEALED_LABEL.length);
      if (sealed.kind === "sealed") expect(await openLabel(web, keys, SLOT, sealed.sealedLabel)).toEqual({ kind: "ok", label });
    }
  });

  it("nothing opens as another space or slot, or under another S", async () => {
    const other = await keysOf(web, counting(0x11, 32));
    expect(await openLabel(web, keys, { ...SLOT, slot: "slot-2" }, SEALED_LABEL)).toEqual({ kind: "failed", reason: "auth" });
    expect(await openLabel(web, keys, { ...SLOT, space: "space-2" }, SEALED_LABEL)).toEqual({ kind: "failed", reason: "auth" });
    expect(await openLabel(web, other, SLOT, SEALED_LABEL)).toEqual({ kind: "failed", reason: "auth" });
  });

  it("one flipped bit anywhere → failed, in every byte of a sealed label", async () => {
    const bytes = fromBase64url(SEALED_LABEL) as Uint8Array;
    for (let at = 0; at < bytes.length; at++) {
      const changed = bytes.slice();
      changed[at] = (changed[at] as number) ^ (1 << at % 8);
      expect((await openLabel(web, keys, SLOT, base64url(changed))).kind, `byte ${at}`).toBe("failed");
    }
  });

  it("refuses labels and places that aren't well-formed", async () => {
    for (const label of ["", "x".repeat(LABEL_BYTES + 1), "ä".repeat(LABEL_BYTES / 2 + 1), "a\u0000b", "a\nb"]) {
      expect(await sealLabel(web, keys, SLOT, label), JSON.stringify(label)).toEqual({ kind: "invalid", part: "label" });
    }
    expect(await sealLabel(web, keys, { ...SLOT, slot: "slot.1" }, "iPad")).toEqual({ kind: "invalid", part: "slot" });
    expect(await openLabel(web, keys, { ...SLOT, space: "" }, SEALED_LABEL)).toEqual({ kind: "failed", reason: "invalid-part" });
    expect(await openLabel(web, keys, SLOT, "!")).toEqual({ kind: "failed", reason: "format" });
  });

  it("refuses an opened label whose padding or length sealing doesn't make", async () => {
    const box = async (plain: number[]) => base64url(await sealBox(web, keys.label, Uint8Array.from(plain), aad));
    const label = [...web.utf8Encode("iPad")];
    for (const plain of [[...label, ...new Uint8Array(27)], [...label, 0, 1, ...new Uint8Array(26)], new Array(LABEL_BYTES).fill(0), [...label, 7, ...new Uint8Array(27)]]) {
      expect(await openLabel(web, keys, SLOT, await box(plain)), JSON.stringify(plain)).toEqual({ kind: "failed", reason: "format" });
    }
  });
});
