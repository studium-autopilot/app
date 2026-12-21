/**
 * A device's label in the device list ("iPhone", "Windows-PC": the app picks it from the device type, never typed), sealed
 * under K_label for its space and slot (`studium-autopilot relay label v1\n<space>\n<slot>` as associated data), so the server
 * can neither read it nor move it to another device's row. It is padded with zeros to `LABEL_BYTES` before sealing, so the
 * sealed length doesn't tell an iPhone from a PC. The package seals what the app gives; the words are the app's.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { openBox, sealBox, type BoxFailure } from "./box";
import type { SpaceKeys } from "./keys";
import { isRelayId } from "./parts";
import type { RelayPlatform } from "./platform";
import { decodeUtf8, startsWithByteOrderMark } from "./text";
import { withoutZeroPadding } from "./zeroPadding";

/** The most a label takes as UTF-8, and what every label is padded to. */
export const LABEL_BYTES = 32;
/** No control characters, so no padding byte (0) can be part of a label. */
const hasControl = (text: string): boolean =>
  [...text].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

/** Where a label belongs: the space and the device's slot on the server. */
export interface LabelRef {
  space: string;
  slot: string;
}

const labelAad = (platform: RelayPlatform, ref: LabelRef) =>
  platform.utf8Encode(`studium-autopilot relay label v1\n${ref.space}\n${ref.slot}`);

export type LabelSeal = { kind: "sealed"; sealedLabel: string } | { kind: "invalid"; part: "space" | "slot" | "label" };

export async function sealLabel(
  platform: RelayPlatform,
  keys: SpaceKeys,
  ref: LabelRef,
  label: string,
): Promise<LabelSeal> {
  if (!isRelayId(ref.space)) return { kind: "invalid", part: "space" };
  if (!isRelayId(ref.slot)) return { kind: "invalid", part: "slot" };
  const bytes = platform.utf8Encode(label);
  if (bytes.length === 0 || bytes.length > LABEL_BYTES || hasControl(label) || startsWithByteOrderMark(label))
    return { kind: "invalid", part: "label" };
  const padded = new Uint8Array(LABEL_BYTES);
  padded.set(bytes);
  return {
    kind: "sealed",
    sealedLabel: base64url(await sealBox(platform, keys.label, padded, labelAad(platform, ref))),
  };
}

/** `format`: bytes, padding or text no sealing makes; the rest as in `box.ts`. */
export type LabelFailure = BoxFailure | "invalid-part";
export type LabelOpen = { kind: "ok"; label: string } | { kind: "failed"; reason: LabelFailure };

export async function openLabel(
  platform: RelayPlatform,
  keys: SpaceKeys,
  ref: LabelRef,
  sealedLabel: string,
): Promise<LabelOpen> {
  if (!isRelayId(ref.space) || !isRelayId(ref.slot)) return { kind: "failed", reason: "invalid-part" };
  const bytes = fromBase64url(sealedLabel);
  if (bytes === null) return { kind: "failed", reason: "format" };
  const opened = await openBox(platform, keys.label, bytes, labelAad(platform, ref));
  if (opened.kind === "failed") return opened;
  const unpadded = withoutZeroPadding(opened.plain, LABEL_BYTES);
  const label = unpadded && decodeUtf8(platform, unpadded);
  return label === null || hasControl(label) ? { kind: "failed", reason: "format" } : { kind: "ok", label };
}
