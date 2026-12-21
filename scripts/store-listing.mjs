#!/usr/bin/env node
/**
 * The App Store images go out with the release (Philip, 14.12.): `release.sh train` makes sure App Store Connect has the
 * release's version and that its screenshots are the ones rendered by `scripts/store-shots.mjs`. It creates only the version's
 * record; attaching the build, submitting and releasing stay with Philip.
 *
 *   node scripts/store-listing.mjs sync <version> <dir> [--dry-run]
 *
 * <dir> holds `iphone/NN-*.png` (1320 × 2868) and `ipad/NN-*.png` (2064 × 2752), in the order they show; the train passes the
 * main checkout's `artifacts/store`. Without images it leaves the listing alone. A set whose files and checksums already match
 * is left as it is, so running it twice changes nothing. Otherwise screenshots Apple already processed with the same file and
 * checksum stay, and the others are uploaded and processed before the old ones are deleted, except as many old ones as Apple's
 * limit of ten per set needs, which go first. A failure can leave a set partly replaced (Apple has no transaction across
 * screenshots); a rerun completes it. Unprocessed or failed screenshots never count as done:
 * a rerun deletes them and uploads again. One writer at a time (the train, or a rerun of the command it prints). Apple takes
 * screenshots only while the version can be edited (not in review); then it says why and changes nothing. --dry-run reads and
 * says what it would do.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_ID, ascRequest } from "./asc-api.mjs";

/** Each device's folder, Apple's display type, and the size Apple takes for it. */
export const DEVICES = [
  { folder: "iphone", displayType: "APP_IPHONE_67", width: 1320, height: 2868 },
  { folder: "ipad", displayType: "APP_IPAD_PRO_3GEN_129", width: 2064, height: 2752 },
];
const MAX_SHOTS = 10;
const LOCALE = "de-DE";
/** No single request may hold up the train for longer, the body included. */
const REQUEST_MS = 60_000;
const limit = () => ({ signal: AbortSignal.timeout(REQUEST_MS) });

/** Version states in which Apple takes new screenshots. */
const EDITABLE = new Set([
  "PREPARE_FOR_SUBMISSION",
  "DEVELOPER_REJECTED",
  "REJECTED",
  "METADATA_REJECTED",
  "INVALID_BINARY",
]);

/** Null when the version's screenshots can change in `state`, else why not. */
export function stateProblem(version, state) {
  return EDITABLE.has(state)
    ? null
    : `${version} is ${state}: Apple takes screenshots only before it is submitted for review`;
}

/** Width and height of a PNG, or null when `bytes` isn't one. */
export function pngSize(bytes) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((b, i) => bytes[i] !== b)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The images of one device in `dir`, in order: name, bytes and MD5 (Apple's `sourceFileChecksum`). Throws on a wrong size. */
export function localShots(dir, device) {
  const folder = path.join(dir, device.folder);
  if (!fs.existsSync(folder)) return [];
  const names = fs
    .readdirSync(folder)
    .filter((name) => /^\d\d-[\w-]+\.png$/.test(name))
    .sort();
  if (names.length > MAX_SHOTS) throw new Error(`${folder}: ${names.length} images, Apple takes at most ${MAX_SHOTS}`);
  return names.map((name) => {
    const bytes = fs.readFileSync(path.join(folder, name));
    const size = pngSize(bytes);
    if (!size || size.width !== device.width || size.height !== device.height) {
      throw new Error(
        `${folder}/${name}: ${size ? `${size.width} × ${size.height}` : "not a PNG"}, expected ${device.width} × ${device.height}`,
      );
    }
    return { name, bytes, checksum: crypto.createHash("md5").update(bytes).digest("hex") };
  });
}

const done = (r) => r.state === "COMPLETE";
const same = (r, shot) => done(r) && r.fileName === shot.name && r.checksum === shot.checksum;

/** Whether the set already shows exactly these images, all processed, in this order. */
export function sameShots(remote, local) {
  return remote.length === local.length && remote.every((r, i) => same(r, local[i]));
}

/**
 * How to turn `remote` into `local` without the set ever holding more than `max`: `keep[i]` is the remote id reused for local
 * shot i (or undefined), `upload` the local shots to send, `before` the remote ones to delete first (unprocessed ones, then old
 * ones from the end as far as the limit needs), `after` the rest to delete once the uploads are processed.
 */
export function plan(remote, local, max = MAX_SHOTS) {
  const unused = new Set(remote);
  const keep = local.map((shot) => {
    const r = [...unused].find((x) => same(x, shot));
    unused.delete(r);
    return r?.id;
  });
  const upload = local.filter((_, i) => !keep[i]);
  const stale = remote.filter((r) => unused.has(r));
  const before = stale.filter((r) => !done(r));
  const old = stale.filter(done);
  while (remote.length - before.length + upload.length > max) before.push(old.pop());
  return { keep, upload, before, after: old };
}

async function must(method, route, body) {
  const r = await ascRequest(method, route, body === undefined ? undefined : JSON.stringify(body), limit());
  if (!r.ok)
    throw new Error(
      `${method} ${route}: HTTP ${r.status} ${(r.json?.errors ?? []).map((e) => e.detail ?? e.title).join("; ")}`,
    );
  return r.json;
}

/** The version's record, created when Apple doesn't have it yet (or what would be, on a dry run). */
async function versionRecord(version, dry) {
  const found = await must(
    "GET",
    `v1/apps/${APP_ID}/appStoreVersions?filter[versionString]=${version}&filter[platform]=IOS`,
  );
  if (found.data.length) return found.data[0];
  if (dry) return null;
  const made = await must("POST", "v1/appStoreVersions", {
    data: {
      type: "appStoreVersions",
      attributes: { platform: "IOS", versionString: version },
      relationships: { app: { data: { type: "apps", id: APP_ID } } },
    },
  });
  console.log(`store listing: created App Store version ${version}`);
  return made.data;
}

async function screenshotSet(localization, displayType) {
  const sets = await must(
    "GET",
    `v1/appStoreVersionLocalizations/${localization}/appScreenshotSets?include=appScreenshots&limit[appScreenshots]=50`,
  );
  const set = sets.data.find((s) => s.attributes.screenshotDisplayType === displayType);
  const byId = new Map((sets.included ?? []).map((x) => [x.id, x]));
  const remote = (set?.relationships.appScreenshots.data ?? []).map(({ id }) => ({
    id,
    fileName: byId.get(id)?.attributes.fileName,
    checksum: byId.get(id)?.attributes.sourceFileChecksum,
    state: byId.get(id)?.attributes.assetDeliveryState?.state,
  }));
  return { set, remote };
}

async function upload(setId, shot) {
  const made = await must("POST", "v1/appScreenshots", {
    data: {
      type: "appScreenshots",
      attributes: { fileName: shot.name, fileSize: shot.bytes.length },
      relationships: { appScreenshotSet: { data: { type: "appScreenshotSets", id: setId } } },
    },
  });
  for (const op of made.data.attributes.uploadOperations) {
    const headers = Object.fromEntries((op.requestHeaders ?? []).map((h) => [h.name, h.value]));
    const res = await fetch(op.url, {
      method: op.method,
      headers,
      body: shot.bytes.subarray(op.offset, op.offset + op.length),
      ...limit(),
    });
    if (!res.ok) throw new Error(`uploading ${shot.name}: HTTP ${res.status}`);
  }
  const id = made.data.id;
  await must("PATCH", `v1/appScreenshots/${id}`, {
    data: { type: "appScreenshots", id, attributes: { uploaded: true, sourceFileChecksum: shot.checksum } },
  });
  return id;
}

/** Waits until Apple processed every new screenshot; throws on a failed one or after 10 minutes. */
async function processed(ids) {
  for (const until = Date.now() + 10 * 60_000; ;) {
    const states = await Promise.all(
      ids.map(async (id) => (await must("GET", `v1/appScreenshots/${id}`)).data.attributes.assetDeliveryState?.state),
    );
    if (states.includes("FAILED")) throw new Error("Apple failed to process a new screenshot");
    if (states.every((s) => s === "COMPLETE")) return;
    if (Date.now() > until) throw new Error("Apple took over 10 minutes to process the new screenshots");
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

async function remove(shots) {
  for (const old of shots) {
    const r = await ascRequest("DELETE", `v1/appScreenshots/${old.id}`, undefined, limit());
    if (!r.ok) throw new Error(`deleting the old screenshot ${old.fileName}: HTTP ${r.status}`);
  }
}

/** Turns one device's set into `local` (see `plan`); returns what it did. */
async function replace(localization, device, local) {
  let { set, remote } = await screenshotSet(localization, device.displayType);
  if (!set) {
    set = (
      await must("POST", "v1/appScreenshotSets", {
        data: {
          type: "appScreenshotSets",
          attributes: { screenshotDisplayType: device.displayType },
          relationships: {
            appStoreVersionLocalization: { data: { type: "appStoreVersionLocalizations", id: localization } },
          },
        },
      })
    ).data;
  }
  const { keep, upload: send, before, after } = plan(remote, local);
  await remove(before);
  const fresh = new Map();
  for (const shot of send) fresh.set(shot, await upload(set.id, shot));
  await processed([...fresh.values()]);
  await remove(after);
  const order = local.map((shot, i) => keep[i] ?? fresh.get(shot));
  await must("PATCH", `v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, {
    data: order.map((id) => ({ type: "appScreenshots", id })),
  });
  return `${send.length} uploaded, ${local.length - send.length} kept, ${before.length + after.length} deleted`;
}

export async function sync(version, dir, dry) {
  const local = DEVICES.map((device) => ({ device, shots: localShots(dir, device) })).filter((d) => d.shots.length);
  if (!local.length) return console.log(`store listing: no images in ${dir}, listing left as it is`);
  const record = await versionRecord(version, dry);
  if (!record)
    return console.log(
      `store listing: would create App Store version ${version} and upload ${local.map((d) => `${d.shots.length} ${d.device.folder}`).join(" and ")} images`,
    );
  const problem = stateProblem(version, record.attributes.appStoreState);
  const locs = await must("GET", `v1/appStoreVersions/${record.id}/appStoreVersionLocalizations`);
  const localization = locs.data.find((l) => l.attributes.locale === LOCALE)?.id;
  if (!localization) throw new Error(`App Store version ${version} has no ${LOCALE} localization`);
  for (const { device, shots } of local) {
    const { remote } = await screenshotSet(localization, device.displayType);
    if (sameShots(remote, shots)) console.log(`store listing: ${device.folder} images up to date`);
    else if (problem) console.log(`store listing: ${device.folder} images differ, but ${problem}`);
    else if (dry)
      console.log(`store listing: would replace ${remote.length} ${device.folder} images by ${shots.length}`);
    else console.log(`store listing: ${device.folder} images ${await replace(localization, device, shots)}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, version, dir, flag] = process.argv.slice(2);
  if (command !== "sync" || !version || !dir || (flag && flag !== "--dry-run")) {
    console.error("usage: node scripts/store-listing.mjs sync <version> <dir> [--dry-run]");
    process.exit(2);
  }
  await sync(version, dir, flag === "--dry-run");
}
