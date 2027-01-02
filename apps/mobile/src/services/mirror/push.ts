/**
 * One push to the student's server, separate from the document sync: after each refresh, in the
 * foreground and in the background task with the budget left. Nothing goes unless the student switched it on after the consent.
 * An unchanged tree sends nothing at all. Otherwise: the server's manifest (another device's stops the push; one that isn't the
 * last this device wrote makes it check every blob again), the folders once, HEAD for each blob it doesn't know (one the server
 * has only a part of counts as missing) and PUT for each
 * missing one that fits the budget, the manifest naming what is up and what stays (`mirrorKeep.ts`: a file this device can't show
 * just now is no reason to take it off the server), then DELETE for the blobs it took off. A push that
 * stops anywhere just runs again; it never fails the refresh. One at a time. Signing out, the switch off, another server or the
 * demo end a running one (`stopMirrorPush`), which then writes nothing more.
 */
import {
  keepOnServer,
  manifestFile,
  mineAfter,
  mineBefore,
  mirrorManifest,
  notNamed,
  planMirror,
  readManifest,
  underNewIds,
  type ManifestFile,
  type MirrorEntry,
} from "@studium-autopilot/uni";
import { mirrorHttp, type MirrorHttp } from "../../native/mirrorHttp";
import { setDevice, type Runtime } from "../runtime";
import { askForBlobs, problemOf } from "./answers";
import { blobOf, diskEntries, placeOf, type DiskEntries } from "./entries";
import { mirrorKeychain } from "./keychain";
import type { MirrorProblem, MirrorValues } from "./values";

/** How long a push in the foreground may take: the rest goes at the next one. */
export const FOREGROUND_PUSH_MS = 5 * 60_000;

/** How long the manifest's PUT may take once the budget ran out, so the blobs that went up are named. */
export const MANIFEST_PUT_MS = 20_000;

const encoder = new TextEncoder();

/** HTTP to the server set up, switched on or not; null before setup, or when this build has no way out. */
export function serverHttp(rt: Runtime): MirrorHttp | null {
  const m = rt.device.mirror;
  const send = rt.deps.mirror?.fetch;
  if (m.consentedAt === null || m.address === null || m.user === null || m.writer === null || !send) return null;
  const user = m.user;
  return mirrorHttp(m.address, () => mirrorKeychain(rt.deps.secrets).authorization(user), send);
}

/** HTTP for a push: only while the student has the mirror switched on. */
export const storedHttp = (rt: Runtime): MirrorHttp | null => (rt.device.mirror.on ? serverHttp(rt) : null);

const save = (rt: Runtime, values: Partial<MirrorValues>) =>
  setDevice(rt, "mirror", { ...rt.device.mirror, ...values });

/** A push that was ended (switched off, another server, signed out, the demo): it writes nothing more. */
class Stopped extends Error {}

/** A signal that aborts after `ms`, or when `also` does; `done` clears its timer. */
function timedSignal(ms: number, also: AbortSignal): { signal: AbortSignal; done(): void } {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, Math.max(0, ms));
  if (also.aborted) abort();
  else also.addEventListener("abort", abort);
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      also.removeEventListener("abort", abort);
    },
  };
}

/**
 * Pushes until `deadline` (ms on the app's clock); joins one that runs. Nothing while signed out of ILIAS (the downloads are gone,
 * and the server's copy stays as it was) or in demo mode, unless to the stand-in server.
 */
export function pushMirror(rt: Runtime, deadline: number): Promise<void> {
  if (rt.mirror.pushing) return rt.mirror.pushing;
  if (!rt.uni.login.stored || !rt.device.mirror.on || (rt.device.demo && !rt.deps.mirror?.standIn))
    return Promise.resolve();
  const cancel = new AbortController();
  const run: Promise<void> = push(rt, deadline, cancel.signal)
    .catch(async (error: unknown) => {
      if (error instanceof Stopped) return;
      rt.deps.onError?.(error, "mirror");
      if (!cancel.signal.aborted) await save(rt, { problem: "app" }).catch(() => undefined);
    })
    .finally(() => {
      if (rt.mirror.pushing === run) {
        rt.mirror.pushing = null;
        rt.mirror.abort = null;
      }
      rt.changed();
    });
  rt.mirror.pushing = run;
  rt.mirror.abort = cancel;
  // The status line shows it running at once, not at the next change.
  rt.changed();
  return run;
}

/**
 * Ends a running push and waits for it: signing out, the switch off, another server, the demo, or the files about to move. What
 * it wrote before stays; it writes nothing after this, and the next push goes on from there.
 */
export async function stopMirrorPush(rt: Runtime): Promise<void> {
  rt.mirror.abort?.abort();
  await rt.mirror.pushing;
}

/** The folder in use. Notes from another one are none its files go on from: forgotten, the worst is a copy too many on the server. */
async function followFolder(rt: Runtime): Promise<string | null> {
  const place = await placeOf(rt);
  const before = rt.device.mirror.place;
  if (place !== null && place !== before)
    await save(rt, { place, mine: {}, ...(before === null ? {} : { hashes: {} }) });
  return place;
}

async function push(rt: Runtime, deadline: number, cancel: AbortSignal): Promise<void> {
  const http = storedHttp(rt);
  // The files move between the device and iCloud Drive: their paths change under the push.
  if (!http || rt.device.documentStorage.moving || rt.docs.storageSettling) return;
  const place = await followFolder(rt);
  const m = rt.device.mirror;
  const address = m.address;
  const live = () => {
    const now = rt.device.mirror;
    if (
      cancel.aborted ||
      !now.on ||
      now.address !== address ||
      !rt.uni.login.stored ||
      (rt.device.demo && !rt.deps.mirror?.standIn)
    )
      throw new Stopped();
  };
  const writer = m.writer ?? "";
  const disk = await diskEntries(rt);
  const inPlace = async () => {
    if ((await placeOf(rt)) !== place) throw new Stopped();
  };
  await inPlace();
  const known = new Set(m.known);
  // What this device has, whatever the server holds beyond it: that alone never asks for a push.
  const has = mirrorManifest(disk.entries.map(manifestFile), { writer, pending: 0 });
  const treeSha = await rt.deps.sha256(encoder.encode(`${has}${[...disk.deleted].sort().join()}`));
  // A problem asks the server again: only it can tell that a wrong password or another device's manifest is settled.
  const settled = [...disk.entries, ...m.named].every((file) => known.has(file.sha256));
  // An older version of the app took a part of a file for the whole: what it left as known is asked for once.
  const older = m.named.length === 0 && m.known.length > 0;
  const idle = settled && !older && m.drops.length === 0 && m.unnamed.length === 0;
  if (idle && treeSha === m.treeSha && !m.takeOver && m.problem === null) {
    live();
    await save(rt, { hashes: disk.hashes });
    return;
  }
  const budget = timedSignal(deadline - rt.deps.clock.now(), cancel);
  try {
    await contact(rt, http, { deadline, signal: budget.signal, cancel, live, inPlace, disk, treeSha, known, writer });
  } finally {
    budget.done();
  }
}

interface Push {
  deadline: number;
  /** The budget's: aborted when the deadline passed or the push was ended. */
  signal: AbortSignal;
  /** The push was ended (`stopMirrorPush`). */
  cancel: AbortSignal;
  /** Throws `Stopped` when the push may write nothing more. */
  live(): void;
  /** Throws `Stopped` when the files aren't in the folder they were listed in any more. */
  inPlace(): Promise<void>;
  disk: DiskEntries;
  /** See `MirrorValues.treeSha`. */
  treeSha: string;
  known: Set<string>;
  writer: string;
}

async function contact(
  rt: Runtime,
  http: MirrorHttp,
  { deadline, signal, cancel, live, inPlace, disk, treeSha, writer, ...start }: Push,
): Promise<void> {
  const m = rt.device.mirror;
  const { entries, hashes, deleted, replaced } = disk;
  let known = start.known;
  const write = (values: Partial<MirrorValues>) => {
    live();
    return save(rt, values);
  };
  const stop = (problem: MirrorProblem, values: Partial<MirrorValues> = {}) =>
    write({ ...values, hashes, problem, total: Math.max(entries.length, m.files) });
  // No answer because the budget ran out is no problem of the server's: the push stops there, and the next one goes on.
  const over = () => {
    live();
    return signal.aborted || rt.deps.clock.now() >= deadline;
  };

  const remote = await http({ method: "GET", path: "manifest.json", signal });
  if (remote === null && over()) return;
  const remoteProblem = problemOf(remote, [200, 404]);
  if (remoteProblem || !remote) return stop(remoteProblem ?? "unreachable");
  const contactAt = rt.deps.clock.now();
  // No list on the server, or one cut off on its way: what this device last named there.
  let server: readonly ManifestFile[] = m.named;
  const remoteSha = remote.status === 200 ? await rt.deps.sha256(encoder.encode(remote.body)) : null;
  if (remoteSha !== null) {
    const read = readManifest(remote.body);
    if (read === "newer" || (read && read.writer !== writer && !m.takeOver)) return stop("other-device", { contactAt });
    server = read?.files ?? m.named;
  }
  // Without `named`, what is known comes from a version of the app that could take a deleted blob for one that is there.
  // An upload no list names yet is none of those, and only its answer says that it is whole when the server names no size.
  if (remoteSha === null || remoteSha !== m.manifestSha || m.named.length === 0)
    known = new Set(m.unnamed.map((one) => one.file.sha256).filter((sha) => start.known.has(sha)));
  // Notes that replace others go by what is there now, not by what a push before confirmed: one that ended before its manifest,
  // or before it deleted what it replaced.
  const again = [
    ...(m.drops.length > 0 ? m.named.filter((file) => file.edited) : []),
    ...m.unnamed.map((one) => one.file),
  ];
  // No manifest: the folder may be gone too (deleted on the server by hand).
  if (m.foldersAt !== m.address || remote.status === 404) {
    for (const path of ["", "blobs/"]) {
      live();
      const made = await http({ method: "MKCOL", path, signal });
      if (made === null && over()) return;
      const problem = problemOf(made, [201, 405]);
      if (problem) return stop(problem, { contactAt, known: [...known] });
    }
    await write({ foldersAt: m.address });
  }

  // Blobs another device or an earlier push already put there cost a HEAD, not an upload.
  const head = (sha: string) => http({ method: "HEAD", path: `blobs/${sha}`, signal });
  const oddSizes = new Map(Object.entries(m.oddSizes));
  const asked = await askForBlobs({
    entries,
    server,
    unnamed: m.unnamed,
    deleted,
    known,
    oddSizes,
    again: new Set(again.map((file) => file.sha256)),
    head,
    over,
  });
  if (asked.problem) return stop(asked.problem, { contactAt, known: [...known] });
  const { gone, odd } = asked;
  const current: MirrorEntry[] = [...entries];
  let { unnamed, mine } = underNewIds(m, replaced);
  const keep = () => keepOnServer({ entries: current, server, unnamed, deleted, replaced, known, gone, mine });
  // Before they go: whenever this push ends, the next one knows what may be up without a name, and for which documents.
  const announce = async (uploads: readonly MirrorEntry[]) => {
    const fresh = notNamed(current, server, new Set([...known, ...uploads.map((entry) => entry.sha256)]));
    if (!fresh.length) return;
    const keys = new Set(fresh.map((entry) => `${entry.id} ${entry.sha256}`));
    unnamed = [
      ...unnamed.filter(({ file }) => !keys.has(`${file.iliasId} ${file.sha256}`)),
      ...fresh.map((entry) => ({ file: manifestFile(entry), downloadedAt: entry.downloadedAt })),
    ];
    mine = mineBefore(mine, fresh);
    // With the hashes: iCloud's placeholder of a file stands for the last one known, which must not be an older version.
    await write({ unnamed, mine, hashes });
  };
  const plan = planMirror({ entries, known, budgetMs: deadline - rt.deps.clock.now() });
  // Before they go, too: an upload that breaks off leaves a part, whatever was known of its blob.
  if (plan.length) await write({ known: [...known], oddSizes: Object.fromEntries(oddSizes) });
  await announce(plan);
  const tried = new Set<string>();
  let falseSizes = true;
  for (const planned of plan) {
    if (over()) break;
    // Several files can have these bytes: one that can't be read now (iCloud's placeholder) holds back none of the others.
    let blob: Awaited<ReturnType<typeof blobOf>> = null;
    for (const one of current.filter((entry) => entry.sha256 === planned.sha256))
      blob ??= await blobOf(rt, one, hashes);
    await inPlace();
    if (!blob) continue;
    const { id } = blob.entry;
    current[current.findIndex((entry) => entry.id === id)] = blob.entry;
    if (blob.entry.sha256 !== planned.sha256) await announce([blob.entry]);
    if (known.has(blob.entry.sha256)) continue;
    live();
    tried.add(blob.entry.sha256);
    const put = await http({
      method: "PUT",
      path: `blobs/${blob.entry.sha256}`,
      body: blob.bytes,
      contentType: "application/octet-stream",
      signal,
    });
    if (put === null && over()) break;
    const problem = problemOf(put, [200, 201, 204]);
    if (problem) return stop(problem, { contactAt, known: [...known] });
    known.add(blob.entry.sha256);
    gone.delete(blob.entry.sha256);
    // The server took it whole, so another size it names now is no reason to send it again: it would go up at every push, and one
    // that breaks off takes the place of the whole one. Asked for the first upload of a push, and for the others if that one's is
    // wrong or theirs was.
    if (falseSizes || odd.has(blob.entry.sha256)) {
      const size = (await head(blob.entry.sha256))?.size;
      falseSizes = size !== undefined && size !== blob.bytes.length;
      if (falseSizes && size !== undefined) oddSizes.set(blob.entry.sha256, size);
    }
    // The status line counts along ("Kopiert … · 12 von 46 Unterlagen").
    const { files, pending } = keep();
    await write({
      known: [...known],
      oddSizes: Object.fromEntries(oddSizes),
      contactAt: rt.deps.clock.now(),
      files: files.length,
      total: files.length + pending,
    });
    rt.changed();
  }

  const { files, pending, drops } = keep();
  const text = mirrorManifest(files, { writer, pending });
  const sha = await rt.deps.sha256(encoder.encode(text));
  const named = new Set(files.map((file) => file.sha256));
  // A file the server lost: what was still to be deleted may be its last whole version, and stays there without a name.
  const lost = server.some((file) => gone.has(file.sha256));
  const dropping = new Set([...(lost ? [] : m.drops), ...drops].filter((blob) => !named.has(blob)));
  // What this manifest doesn't settle, read before the blobs it takes off count as unknown. One tried without an answer may have
  // arrived, whatever the server said before it: the next push asks.
  const open = unnamed.filter(({ file: { sha256: of } }) => !known.has(of) && (!gone.has(of) || tried.has(of)));
  // Before the manifest: once it is up, nothing else says which blobs it took off. They count as unknown from here on, since a
  // DELETE can arrive without its answer: a file that has these bytes again asks the server first.
  for (const blob of dropping) known.delete(blob);
  await write({ drops: [...dropping], named: files, known: [...known] });
  // Compared with what the server has, not with what was last sent: that one's answer may have got lost.
  if (sha !== remoteSha) {
    live();
    // A time of its own, not the budget's, which may have run out: the blobs that went up get named.
    const tail = timedSignal(MANIFEST_PUT_MS, cancel);
    const put = await http({
      method: "PUT",
      path: "manifest.json",
      body: text,
      contentType: "application/json; charset=utf-8",
      signal: tail.signal,
    }).finally(tail.done);
    const problem = problemOf(put, [200, 201, 204]);
    if (problem) return stop(problem, { contactAt, known: [...known] });
  }
  await write({
    manifestSha: sha,
    takeOver: false,
    known: [...known],
    files: files.length,
    total: files.length + pending,
    hashes,
    treeSha,
    unnamed: open,
    mine: mineAfter(mine, { entries: current, known, open }),
  });

  // Only once the new manifest is up: until then the old one names them. And only while all it names and every file of this device
  // is there and whole: what one of them replaced may be the last whole version.
  const whole = pending === 0 && files.every((file) => known.has(file.sha256));
  for (const blob of whole ? [...dropping] : []) {
    if (over()) break;
    const answer = await http({ method: "DELETE", path: `blobs/${blob}`, signal });
    if (problemOf(answer, [200, 204, 404])) break;
    dropping.delete(blob);
  }
  const now = rt.deps.clock.now();
  await write({
    known: [...known],
    drops: [...dropping],
    contactAt: now,
    problem: null,
    completeAt: pending === 0 ? now : rt.device.mirror.completeAt,
  });
}
