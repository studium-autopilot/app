/**
 * What a token of a link whose app answers file requests gets for `get_document` (docs/connector.md › Files): the request written
 * to the store sealed under K, the device woken, and the wait for its copy. Only a connection the student confirmed in the app
 * asks: a sign-in nobody confirmed wakes no phone and makes no upload. A copy that is there (the same file asked for within its
 * hour) is served without waking anyone; a device that can't be woken (no push address, push switched off, the Windows app) gets
 * the request for when it next opens, and the call answers at once that it waits. The wait costs no CPU, only D1 reads
 * (`WAITS_MS`). Nothing read here is trusted until it opens under K.
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import type { Platform } from "../crypto";
import { randomId } from "../keys";
import type { ClientInfo, LinkRecord } from "../store";
import { openFile, type FileAbout } from "./fileBlob";
import { AGAIN_MS, CLAIM_MS, COPY_MS, FILES_PER_DAY, MAX_WAITING, WAITS_MS } from "./fileRules";
import type { FileRequestRecord, FileStore, FileUnavailable } from "./fileStore";
import { openPushTarget, type PushTarget } from "./pushTarget";
import { fileRequestId, sealFileRequest, type FileRequest } from "./requestBlob";

/** What came of a push: `off` where the server has no credentials for that service, `gone` when the service says the address is. */
export type PushResult = "sent" | "off" | "gone" | "failed";

/**
 * What a wake-up carries: the request's id, who asks (named as the consent page named it), and when the request expires (so the
 * push provider drops an undelivered wake once D1 does), never what is asked for (no document, course or page: the lock screen,
 * AGENTS.md › Promises).
 */
export interface FileWake {
  id: string;
  assistant: Pick<ClientInfo, "kind" | "host">;
  /** When the request expires (Unix ms). */
  expiresAt: number;
}

/** Sends the wake-up (`push/`); absent: the server pushes nothing. */
export interface FilePusher {
  push(target: PushTarget, wake: FileWake): Promise<PushResult>;
}

/** What the server waits with: its pauses (a Worker's timer, a test's clock) and its pusher. */
export interface FileWaking {
  sleep(ms: number): Promise<void>;
  pusher?: FilePusher;
}

export type FileFetch =
  /** The device's copy, opened: its description and its base64 in chunks, as they go into the answer under `mark` (`FilePart`). */
  | { kind: "file"; about: FileAbout; base64: Uint8Array[]; storedAt: number; mark: string }
  /** The device said it can't. */
  | { kind: "unavailable"; reason: FileUnavailable }
  /** No answer within the wait. `woken`: the device was woken (or was a moment before); else it gets the request when it opens. */
  | { kind: "no_answer"; device: "phone" | "computer"; woken: boolean }
  /** The student hasn't confirmed this connection in the app. */
  | { kind: "unconfirmed" }
  /** The link's files of the day are spent: until Berlin midnight. */
  | { kind: "limited"; retryAfter: number }
  /** Everyone's requests are at their cap, or a request of that id is in a state this call can't take (its copy being deleted). */
  | { kind: "busy" }
  /** A copy is there but doesn't open under K. */
  | { kind: "unreadable" }
  /** The link or its request went while the call ran. */
  | { kind: "ended" };

export interface FileAccess {
  fetch(request: FileRequest): Promise<FileFetch>;
}

export interface FileFetcherDeps {
  files: FileStore;
  platform: Platform;
  clock: Clock;
  key: Uint8Array;
  link: LinkRecord;
  /** The grant's client, which the wake-up names. */
  client: ClientInfo;
  /** The grant was acknowledged in the app. */
  confirmed: boolean;
  waking: FileWaking;
}

/** A request whose last wake's push didn't go out (`unwake`): nobody woke the device. */
const givenBack = (row: FileRequestRecord): boolean => row.state === "waiting" && row.answeredAt !== null;

const untilMidnight = (clock: Clock): number =>
  Math.max(1, Math.ceil((berlinToUtc(addDays(berlinToday(clock), 1), 0) - clock.now()) / 1000));

export function fileFetcher(deps: FileFetcherDeps): FileAccess {
  const { files, platform, clock, key, link, client, waking } = deps;
  const device = link.fileKind === "desktop" ? "computer" : "phone";

  async function serve(row: FileRequestRecord): Promise<FileFetch> {
    const blob = await files.read(row.id, row.mark, row.bytes ?? 0);
    if (blob === null) return { kind: "ended" };
    const opened = await openFile(platform, key, link.id, row.id, blob);
    if (opened.kind !== "ok") {
      // The copy goes and the request is answered `failed`, so a call after `AGAIN_MS` asks the device anew rather than meeting this
      // copy for the rest of its hour (the device can't replace a stored copy). One R2 didn't delete goes at the hourly sweep.
      await files.release(row.id, link.id, row.mark, clock.now());
      return { kind: "unreadable" };
    }
    return {
      kind: "file",
      about: opened.about,
      base64: opened.chunks,
      storedAt: row.answeredAt ?? row.pushedAt,
      mark: `file-${randomId(platform)}`,
    };
  }

  /** The answer a row already holds, or null while it waits. */
  const answered = (row: FileRequestRecord): Promise<FileFetch> | FileFetch | null =>
    row.state === "stored"
      ? serve(row)
      : row.state === "unavailable"
        ? { kind: "unavailable", reason: row.reason ?? "failed" }
        : null;

  /**
   * Wakes the phone for the wake `mark` took; true when the push went out. One that didn't is given back (`unwake`): a call
   * already waiting on it stops, and one within the next half minute answers at once rather than waiting for a phone nobody
   * woke. It doesn't wake again before then, so calls while pushes fail take one of the link's day a half minute, not one each.
   * An address the service calls gone is forgotten, so the app registers a new one. A device without a push (none registered,
   * the Windows app) has nothing to give back: it gets the request when it opens.
   */
  async function push(id: string, mark: string, expiresAt: number): Promise<boolean> {
    const sealed = link.filePush ?? null;
    if (!waking.pusher || sealed === null || device !== "phone") return false;
    const target = await openPushTarget(platform, key, link.id, sealed);
    const result =
      target === null
        ? "failed"
        : await waking.pusher.push(target, { id, assistant: { kind: client.kind, host: client.host }, expiresAt });
    if (result === "sent") return true;
    if (result === "gone") await files.forgetPush(link.id, sealed);
    await files.unwake(id, link.id, mark, clock.now());
    return false;
  }

  /** Writes the request or wakes it again; what to do next (the mark of a wake this call took and its expiry), or the answer. */
  async function ask(
    id: string,
    request: FileRequest,
    row: FileRequestRecord | null,
  ): Promise<{ wake: string | null; expiresAt: number } | FileFetch> {
    const now = clock.now();
    const day = berlinToday(clock);
    const mark = randomId(platform);
    if (row === null) {
      const expiresAt = now + COPY_MS;
      const sealed = await sealFileRequest(platform, key, link.id, id, request);
      const asked = await files.ask(
        { id, linkId: link.id, sealed, expiresAt, mark },
        { now, day, perDay: FILES_PER_DAY, maxWaiting: MAX_WAITING },
      );
      if (asked === "limited") return { kind: "limited", retryAfter: untilMidnight(clock) };
      if (asked === "full") return { kind: "busy" };
      if (asked === "gone") return { kind: "ended" };
      return { wake: asked === "asked" ? mark : null, expiresAt };
    }
    const woken = await files.wake(id, link.id, mark, {
      now,
      day,
      perDay: FILES_PER_DAY,
      again: AGAIN_MS,
      stale: CLAIM_MS,
    });
    return woken === "limited"
      ? { kind: "limited", retryAfter: untilMidnight(clock) }
      : { wake: woken === "woken" ? mark : null, expiresAt: row.expiresAt };
  }

  return {
    async fetch(request) {
      if (!deps.confirmed) return { kind: "unconfirmed" };
      const id = await fileRequestId(platform, key, link.id, request);
      let row = await files.get(id, link.id);
      if (row !== null && row.expiresAt <= clock.now()) {
        if (!(await files.drop(id, link.id, clock.now()))) return { kind: "busy" };
        row = null;
      }
      // A copy within its hour, or the device's "can't" of the last half minute, answers without waking anyone; so does a wake of
      // the last half minute whose push didn't go out.
      const recent =
        row !== null &&
        (row.state === "stored" || (row.state === "unavailable" && (row.answeredAt ?? 0) > clock.now() - AGAIN_MS));
      if (row !== null && recent) return (await answered(row)) as FileFetch;
      if (row !== null && givenBack(row) && row.pushedAt > clock.now() - AGAIN_MS)
        return { kind: "no_answer", device, woken: false };
      const next = await ask(id, request, row);
      if ("kind" in next) return next;
      // Not woken by this call: woken by another a moment ago, which the wait shares (one whose push didn't go out answered above),
      // or claimed and on its way (a claim that died is woken again after `CLAIM_MS`).
      const wakeable = device === "phone" && (link.filePush ?? null) !== null && waking.pusher !== undefined;
      const pushed = next.wake !== null ? await push(id, next.wake, next.expiresAt) : wakeable;
      let waiting = pushed;
      // The app may have listed and uploaded (or claimed) the request since this call read it: while the push waited on Apple or
      // Google, or, for a device nobody pushes, while the wake ran. Serve it or wait on it.
      if (!pushed) {
        const after = await files.get(id, link.id);
        if (after === null) return { kind: "ended" };
        const done = answered(after);
        if (done !== null) return done;
        waiting = after.state === "claimed";
      }
      if (!waiting) return { kind: "no_answer", device, woken: false };
      for (const ms of WAITS_MS) {
        await waking.sleep(ms);
        const current = await files.get(id, link.id);
        if (current === null) return { kind: "ended" };
        // The wake this call shared was given back while its push was on the way, or the claim it waited on was taken back (another
        // call's wake of a claim that died) for a device nobody pushed: either way nobody woke it.
        if (givenBack(current) || (!pushed && current.state === "waiting"))
          return { kind: "no_answer", device, woken: false };
        const done = answered(current);
        if (done !== null) return done;
      }
      // Nothing came. Only a phone that was pushed shows the notification; one that wasn't was waited on for its claim.
      return { kind: "no_answer", device, woken: pushed };
    },
  };
}
