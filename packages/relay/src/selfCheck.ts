/**
 * The relay's crypto checked on the device that runs it (docs/relay.md › The self-check). Each device kind brings its own
 * AES-GCM, SHA-256, gzip and UTF-8 (`RelayPlatform`), and one that opens its own bytes but differs from the others passes every
 * probe of its own: it writes files no other device reads and reads none of theirs, silently (Android 9's expo-crypto returned
 * 16 zero bytes behind every plaintext). So the golden S goes through every format here as the golden tests take it through
 * WebCrypto: the keys, then a file, a name, a label and a join, each sealed with its golden IV and compared byte for byte, and
 * each golden opened and compared with what was sealed. The file's text holds characters of 2, 3 and 4 bytes in UTF-8, and a
 * second, long file runs to 17 blocks: a binding can go wrong only past its first block or past 64 KiB (a bridge that copies in
 * slices), or only outside the BMP (Java's "modified UTF-8" writes such a character as two 3-byte halves). A file also goes
 * through the platform's own gzip and a random IV, which no golden pins, and must open to its text again; a flipped tag and
 * another place must not open (`auth`), and the platform's gunzip must stop at its limit. Before all that, two random draws of
 * S's length and of an IV's must differ: a constant `randomBytes` seals what every device opens, but gives every space the same
 * S and every file the same IV. The answer names the first step that differs, never bytes.
 */
import { base64url } from "@studium-autopilot/connector/client";
import { openFile, sealFile } from "./envelope";
import { openJoin, sealJoin } from "./join";
import type { JoinCode } from "./joinCode";
import { crc32 } from "./crc32";
import { deriveSpaceKeys, SPACE_KEY_BYTES, type SpaceKeys } from "./keys";
import { openLabel, sealLabel } from "./labels";
import { openName, sealName } from "./names";
import type { FileRef } from "./parts";
import type { RelayPlatform } from "./platform";

export type SelfCheckStep = "random" | "keys" | "file" | "name" | "label" | "join";
export type SelfCheck = { kind: "ok" } | { kind: "failed"; step: SelfCheckStep };

/** `count` bytes counting up from `start`: the goldens' S and IVs (`testing/fixtures.ts`). */
const counting = (start: number, count: number): Uint8Array =>
  Uint8Array.from({ length: count }, (_, i) => (start + i) & 0xff);

const SPACE_KEY = counting(0x10, 32);
const FILE: FileRef = { space: "space-1", device: "d0abc123def45", name: "state.json" };
const SLOT = { space: FILE.space, slot: "slot-1" };
/** A to-do with characters of 2, 3 and 4 bytes in UTF-8 ("Ü", "–", "📚"). */
const todo = (i: number) => `["todo","t${i}",{"title":"Übungsblatt ${i} – Klausur 📚"}]`;
const TEXT = `{"v":1,"rows":[${todo(1)}]}`;
/** 1,090 to-dos, 67,556 bytes: two stored deflate blocks, padded to 17 blocks of 4 KiB, one past 64 KiB. Made when checked. */
const longText = () => `{"v":1,"rows":[${Array.from({ length: 1_090 }, (_, i) => todo(i)).join(",")}]}`;
const LABEL = "iPhone";
const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;
const IV = {
  file: counting(0xa0, 12),
  name: counting(0xb0, 12),
  label: counting(0xc0, 12),
  join: counting(0xd0, 12),
  longFile: counting(0xe0, 12),
};

/** What WebCrypto makes of those inputs, as the formats' golden tests pin it; base64url. */
const GOLDEN = {
  keys: [
    "LNrH-645CnPfEZvwtgBnxLWir4dTwj56T5mLsGWuxIA",
    "f6YarvEHMdlyqiaR1FKOerWyZlH_8pcUR8PMD80ZlPs",
    "T0pilOKJCYyoFzh-qo2wVEJLAnsiD5VqM5chlnzmEbM",
    "iqLdfLJvWc5CsIqRMQ8h0VGIwgc6fVn4H9w2XoYlLZk",
  ],
  /**
   * SHA-256 of the sealed files, 4,125 and 69,661 bytes, their text's UTF-8 in stored gzip (`storedGzip`): the keys' step has held
   * the platform's SHA-256 to WebCrypto's already.
   */
  file: "0AgNmTPdp8AInQ5zt15235AquQDc8W6CO6d0rNLSFKI",
  longFile: "fAqdsO3UQn146yzBnduuya_O9o84_VtD9WuoGSJAvRU",
  pathId: "Lz0-DocbA2IfI-Wmt5_02A",
  name:
    "AbCxsrO0tba3uLm6uz4ODYdCQuHK2FLaP8Grzheuj0ujrSnBAefqD2ai2qOBRV2RyYr-yhTLNRTpm0Sd-EVZCNbqrX59BSgxa9GmtUTovv0G41Pb5a8QUhop3-GN2sgj40TNAO3rydnpkoAjjQ4X" +
    "BZ0F3sCz9UwqWPFppWdw13gPT7ukFGQL4XKNV7yIcWOG9zcK4DxXBKVNu86j4bSyeFzXHrx5P9yKe6vLVe-2_YG6Ecle3XONwe3sZSWyOQYbRRbXftHqSvH_BqJ5wVKV8jkf0KyR9nkYFDyZfbxJ",
  label: "AcDBwsPExcbHyMnKy51mi9bb_KhSkfBHOKKaPR_XGIW5nBs7ruRio8ZTWsy2k4tVOQdJyjIi3105LGma6w",
  lookup: "AuOxJ_LI0J0sQmAs-UTcIcA30DBncEfFf_GTOL_gmco",
  join:
    "AdDR0tPU1dbX2Nna2yGAJFW9lf0x6cWMhPOLSXhHfbCZLYSjYiBZNtdEFgJTwHTxPx-bC9_Fxn-h7Hb0uBFHbA4bzbbxOjiYPlxLXByWoOOBKXjA9_Aik92F-dk98L2QuPdb4y3ZuQpQLnIuFPtCLbB_" +
    "HUO1ISRFU7LF1BNe6tTWGKMdnKKO6prwXkG7iEp2gKocQyOjRuKRcet7eq3fYeOh2Hh4hnOBaqDBlQfAuaGBdtH3G6gu6WgVSIV9AniUo_5WlXadyGJmf2xIXvvN8RM",
};

/** The most one stored deflate block holds (RFC 1951 §3.2.4). */
const STORED_BLOCK = 0xffff;

/**
 * `data` as one gzip member of stored deflate blocks, the header's time 0 and OS unknown: what every inflater opens, so a golden's
 * sealed bytes depend on the platform's UTF-8 but not on its gzip.
 */
function storedGzip(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / STORED_BLOCK));
  const out = new Uint8Array(10 + blocks * 5 + data.length + 8);
  const view = new DataView(out.buffer);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
  let at = 10;
  for (let block = 0; block < blocks; block++) {
    const chunk = data.subarray(block * STORED_BLOCK, (block + 1) * STORED_BLOCK);
    out[at] = block === blocks - 1 ? 1 : 0;
    view.setUint16(at + 1, chunk.length, true);
    view.setUint16(at + 3, chunk.length ^ 0xffff, true);
    out.set(chunk, at + 5);
    at += 5 + chunk.length;
  }
  view.setUint32(at, crc32(data), true);
  view.setUint32(at + 4, data.length, true);
  return out;
}

/** `platform` drawing `iv` as a sealing's one random draw, and gzipping to stored blocks where `gzip`: a golden's inputs. */
function scripted(platform: RelayPlatform, iv: Uint8Array, gzip = false): RelayPlatform {
  return {
    ...platform,
    crypto: {
      ...platform.crypto,
      randomBytes(length) {
        if (length !== iv.length) throw new RangeError("A golden draws only its IV.");
        return iv.slice();
      },
    },
    gzip: gzip ? async (data) => storedGzip(data) : platform.gzip,
  };
}

async function goldenKeys(platform: RelayPlatform): Promise<SpaceKeys | null> {
  const derived = await deriveSpaceKeys(platform, SPACE_KEY);
  if (derived.kind !== "ok") return null;
  const { file, name, path, label } = derived.keys;
  return [file, name, path, label].every((key, i) => base64url(key) === GOLDEN.keys[i]) ? derived.keys : null;
}

/** The length of an IV, the sealing's other random draw. */
const IV_BYTES = 12;

/** Two draws of `length` that differ, neither one byte repeated. */
function drawsHold(platform: RelayPlatform, length: number): boolean {
  const [first, second] = [platform.crypto.randomBytes(length), platform.crypto.randomBytes(length)];
  const varied = (draw: Uint8Array) => draw.length === length && draw.some((byte) => byte !== draw[0]);
  return varied(first) && varied(second) && first.some((byte, i) => byte !== second[i]);
}

/** Random draws of S's length and of an IV's. */
const randomHolds = (platform: RelayPlatform): boolean =>
  drawsHold(platform, SPACE_KEY_BYTES) && drawsHold(platform, IV_BYTES);

async function goldenFileHolds(
  platform: RelayPlatform,
  keys: SpaceKeys,
  text: string,
  iv: Uint8Array,
  golden: string,
): Promise<boolean> {
  const sealed = await sealFile(scripted(platform, iv, true), keys, FILE, text);
  if (sealed.kind !== "sealed" || base64url(await platform.crypto.sha256(sealed.bytes)) !== golden) return false;
  const opened = await openFile(platform, keys, FILE, sealed.bytes);
  return opened.kind === "ok" && opened.text === text;
}

async function fileHolds(platform: RelayPlatform, keys: SpaceKeys): Promise<boolean> {
  if (!(await goldenFileHolds(platform, keys, TEXT, IV.file, GOLDEN.file))) return false;
  if (!(await goldenFileHolds(platform, keys, longText(), IV.longFile, GOLDEN.longFile))) return false;
  const own = await sealFile(platform, keys, FILE, TEXT);
  if (own.kind !== "sealed") return false;
  const reopened = await openFile(platform, keys, FILE, own.bytes);
  if (reopened.kind !== "ok" || reopened.text !== TEXT) return false;
  return (await refusesWhatItMust(platform, keys, own.bytes)) && (await gunzipStops(platform));
}

/**
 * A platform must also refuse: a flipped tag and a file opened at another place (its associated data) fail as `auth`, or it
 * would take a changed or moved file for the student's.
 */
async function refusesWhatItMust(platform: RelayPlatform, keys: SpaceKeys, sealed: Uint8Array): Promise<boolean> {
  const flipped = sealed.slice();
  flipped[flipped.length - 1] = (flipped[flipped.length - 1] as number) ^ 1;
  const tag = await openFile(platform, keys, FILE, flipped);
  const moved = await openFile(platform, keys, { ...FILE, name: "learning-2026-01.jsonl" }, sealed);
  return tag.kind === "failed" && tag.reason === "auth" && moved.kind === "failed" && moved.reason === "auth";
}

/** The platform's gunzip stops at its `maxBytes` (null), so a bomb that passes the walk's count still can't run it long. */
async function gunzipStops(platform: RelayPlatform): Promise<boolean> {
  const packed = await platform.gzip(new Uint8Array(GUNZIP_PROBE.bytes));
  return (await platform.gunzip(packed, GUNZIP_PROBE.max)) === null;
}

const GUNZIP_PROBE = { bytes: 64 * 1024, max: 1024 };

async function nameHolds(platform: RelayPlatform, keys: SpaceKeys): Promise<boolean> {
  const sealed = await sealName(scripted(platform, IV.name), keys, FILE);
  if (sealed.kind !== "sealed" || sealed.pathId !== GOLDEN.pathId || sealed.sealedName !== GOLDEN.name) return false;
  const opened = await openName(platform, keys, FILE.space, GOLDEN.pathId, GOLDEN.name);
  return opened.kind === "ok" && opened.device === FILE.device && opened.name === FILE.name;
}

async function labelHolds(platform: RelayPlatform, keys: SpaceKeys): Promise<boolean> {
  const sealed = await sealLabel(scripted(platform, IV.label), keys, SLOT, LABEL);
  if (sealed.kind !== "sealed" || sealed.sealedLabel !== GOLDEN.label) return false;
  const opened = await openLabel(platform, keys, SLOT, GOLDEN.label);
  return opened.kind === "ok" && opened.label === LABEL;
}

async function joinHolds(platform: RelayPlatform): Promise<boolean> {
  const payload = { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel: GOLDEN.label };
  const sealed = await sealJoin(scripted(platform, IV.join), CODE, payload);
  if (sealed.kind !== "sealed" || sealed.lookup !== GOLDEN.lookup || sealed.blob !== GOLDEN.join) return false;
  const opened = await openJoin(platform, CODE, GOLDEN.join);
  if (opened.kind !== "ok") return false;
  const { space, spaceKey, slot, sealedLabel } = opened.payload;
  return (
    space === payload.space &&
    base64url(spaceKey) === base64url(SPACE_KEY) &&
    slot === payload.slot &&
    sealedLabel === payload.sealedLabel
  );
}

const STEPS: readonly [SelfCheckStep, (platform: RelayPlatform, keys: SpaceKeys) => Promise<boolean>][] = [
  ["file", fileHolds],
  ["name", nameHolds],
  ["label", labelHolds],
  ["join", joinHolds],
];

/**
 * Whether `platform` draws at random and seals and opens every format exactly as every other device kind does. A step that
 * throws fails as one that differs: a platform that can't run the goldens can't be trusted with the student's files either.
 */
export async function checkPlatform(platform: RelayPlatform): Promise<SelfCheck> {
  let step: SelfCheckStep = "random";
  try {
    if (!randomHolds(platform)) return { kind: "failed", step };
    step = "keys";
    const keys = await goldenKeys(platform);
    if (!keys) return { kind: "failed", step };
    for (const [name, holds] of STEPS) {
      step = name;
      if (!(await holds(platform, keys))) return { kind: "failed", step };
    }
    return { kind: "ok" };
  } catch {
    return { kind: "failed", step };
  }
}
