/**
 * The app's side of a sync with Notion (`packages/notion`): when one may run, the access and its renewal, and what the settings
 * show of it. One at a time; one asked for meanwhile runs right after, so a tick made during a sync isn't left for the next
 * refresh. It never fails anything else: what goes wrong is reported and stays the link's problem.
 */
import {
  REFRESH_PATH,
  REVOKE_PATH,
  readAccess,
  syncNotion,
  type NotionHttp,
  type SourceName,
} from "@studium-autopilot/notion";
import { untilAborted } from "../../native/abortable";
import { notionBroker, notionHttp } from "../../native/notionHttp";
import type { AppSnapshot } from "../../state/store";
import { setDevice, setDevices, sleepFor, type Runtime } from "../runtime";
import { applyIncoming } from "./incoming";
import { notionContent, notionFiles } from "./documents";
import { notionKeychain } from "./keychain";
import { notionRows } from "./rows";
import type { NotionValues } from "./values";
import { NOTION_WORDS } from "./words";

/** The first sync uploads a semester's documents at one or two a second; what is left goes at the next one. */
export const FOREGROUND_SYNC_MS = 10 * 60_000;

export interface NotionWork {
  snapshotOf(rt: Runtime): AppSnapshot;
  /** Dates changed: reminders and widgets follow. */
  datesChanged(rt: Runtime): Promise<void>;
}

/** How long a sync has: until `deadline` on the clock, and no longer than until `cut` fires (a background task's end). */
export interface NotionTurn {
  deadline: number;
  cut?: AbortSignal;
}

/** Demo mode never writes its invented student into a real Notion; signed out, the ILIAS dates are gone and would go there too. */
export const mayUseNotion = (rt: Runtime): boolean =>
  rt.deps.notion !== undefined && rt.uni.login.stored && (!rt.device.demo || rt.deps.notion.standIn === true);

const partsOf = (rt: Runtime): SourceName[] =>
  (Object.entries(rt.device.notion.parts) as [SourceName, boolean][]).flatMap(([name, on]) => (on ? [name] : []));

const save = (rt: Runtime, values: Partial<NotionValues>) =>
  setDevice(rt, "notion", { ...rt.device.notion, ...values });

/**
 * A new access for the one Notion no longer takes, both halves stored before use. One at a time and never cut short, whoever
 * stops waiting for it: Notion may have ended the old one already, and the new one would be lost on its way.
 */
function renew(rt: Runtime): NonNullable<Runtime["notion"]["renewing"]> {
  const { fetch, origin } = rt.deps.notion as NonNullable<Runtime["deps"]["notion"]>;
  const keychain = notionKeychain(rt.deps.secrets);
  const broker = notionBroker(origin, fetch);
  const ask = async () => {
    const refreshToken = (await keychain.access())?.refreshToken;
    if (!refreshToken) return "refused";
    const fresh = await broker(REFRESH_PATH, { refreshToken });
    // Our server or Notion can't be asked now: no reason to send the student through the sign-in again.
    if (fresh === null || fresh.status >= 500) return "unreachable";
    const access = fresh.status === 200 ? readAccess(fresh.body) : null;
    if (access === null) return "refused";
    if ((await keychain.access())?.refreshToken !== refreshToken) {
      // Disconnected meanwhile: the new access must not come back into the Keychain, nor stay with Notion.
      await broker(REVOKE_PATH, { accessToken: access.accessToken });
      return "unreachable";
    }
    // Notion may leave the refresh token out where it still holds.
    await keychain.saveAccess({ ...access, refreshToken: access.refreshToken ?? refreshToken });
    return "renewed";
  };
  return (rt.notion.renewing ??= ask()
    .catch(() => "unreachable" as const)
    .finally(() => void (rt.notion.renewing = null)));
}

/** Notion's API with the stored access; a refused one is renewed once. */
function apiOf(rt: Runtime, end: AbortSignal): NotionHttp {
  const { fetch } = rt.deps.notion as NonNullable<Runtime["deps"]["notion"]>;
  const { clock, secrets } = rt.deps;
  const http = notionHttp(fetch, async () => (await notionKeychain(secrets).access())?.accessToken ?? null, end);
  let renewed = false;
  return async (request, ms) => {
    const until = clock.now() + ms;
    const answer = await http(request, ms);
    if (answer?.status !== 401 || renewed) return answer;
    const said = await untilAborted(renew(rt), end).catch(() => "unreachable" as const);
    if (said !== "renewed") return said === "refused" ? answer : null;
    renewed = true;
    const left = until - clock.now();
    return left > 0 ? http(request, left) : null;
  };
}

/** A sync, or one more after the one that runs. Resolves when it is through, for the caller at the latest when `turn.cut` fires. */
export function runNotion(rt: Runtime, work: NotionWork, turn: NotionTurn): Promise<void> {
  const { notion } = rt;
  if (notion.held > 0 || rt.device.notion.consentedAt === null || !partsOf(rt).length || !mayUseNotion(rt))
    return Promise.resolve();
  if (notion.next === null || turn.deadline > notion.next.deadline) notion.next = turn;
  if (notion.running === null) {
    notion.running = turns(rt, work);
    rt.changed();
  }
  return turn.cut ? untilAborted(notion.running, turn.cut).catch(() => undefined) : notion.running;
}

/** The sync asked for, and whatever is asked for until it is through. */
async function turns(rt: Runtime, work: NotionWork): Promise<void> {
  const { notion } = rt;
  for (let turn = notion.next; turn !== null; turn = notion.next) {
    const abort = new AbortController();
    const stop = () => abort.abort();
    Object.assign(notion, { next: null, abort });
    turn.cut?.addEventListener("abort", stop);
    try {
      await once(rt, work, turn.deadline, abort.signal);
    } catch (error) {
      rt.deps.onError?.(error, "notion");
      if (!abort.signal.aborted) await save(rt, { problem: "app" }).catch(() => undefined);
    } finally {
      turn.cut?.removeEventListener("abort", stop);
    }
  }
  // In one step with the loop's end: whoever asks from here on starts a sync instead of joining one that is through.
  Object.assign(notion, { running: null, abort: null, progress: null });
  rt.changed();
}

/** Ends a running sync and waits for it; what it wrote stays, and the next one goes on from there. */
export async function stopNotion(rt: Runtime): Promise<void> {
  rt.notion.next = null;
  rt.notion.abort?.abort();
  await rt.notion.running;
}

/** `work` with no sync running, nor starting however one is asked for meanwhile. */
export async function withoutNotion<T>(rt: Runtime, work: () => Promise<T>): Promise<T> {
  rt.notion.held++;
  try {
    await stopNotion(rt);
    return await work();
  } finally {
    rt.notion.held--;
  }
}

async function once(rt: Runtime, work: NotionWork, deadline: number, ended: AbortSignal): Promise<void> {
  let shown = 0;
  let waiting = 0;
  const end = await syncNotion(
    {
      http: apiOf(rt, ended),
      sleep: (ms) => untilAborted(sleepFor(rt)(ms), ended).catch(() => undefined),
      now: () => rt.deps.clock.now(),
      get deadline() {
        return ended.aborted ? -Infinity : deadline;
      },
      words: NOTION_WORDS,
      parts: partsOf(rt),
      rows: () => notionRows(work.snapshotOf(rt)),
      // While the files move between the device and iCloud Drive their paths change: the next sync has them.
      files: async () => (rt.device.documentStorage.moving || rt.docs.storageSettling ? [] : notionFiles(rt)),
      async content(id) {
        const file = await notionContent(rt, id);
        if (file !== "wifi") return file;
        waiting++;
        return null;
      },
      async gone(name, state) {
        const { parts, deleted } = rt.device.notion;
        const notion = { ...rt.device.notion, parts: { ...parts, [name]: false }, deleted: [...deleted, name] };
        await setDevices(rt, { notion, notionRows: state });
        rt.changed();
      },
      async apply(changes) {
        await applyIncoming(rt, changes);
        if (changes.some((change) => change.kind === "tick")) await work.datesChanged(rt);
        rt.changed();
      },
      keep: (state) => setDevice(rt, "notionRows", state),
      progress(part, done, total) {
        rt.notion.progress = { part, done, total };
        // The line counts in steps: a new snapshot for each row would redraw every screen three times a second.
        if (part !== "files" && Math.abs(done - shown) < 10 && done < total) return;
        shown = done;
        rt.changed();
      },
      refused: (code) => rt.deps.onError?.(new Error(`notion refused a row: ${code ?? "no code"}`), "notion"),
    },
    rt.device.notionRows,
  );
  const now = rt.deps.clock.now();
  if (end.kind === "done")
    return setDevices(rt, {
      notion: { ...rt.device.notion, syncedAt: now, problem: null, waiting },
      notionRows: end.state,
    });
  // Out of time, or Notion is busy: nothing the student could do, the next sync goes on.
  await save(rt, { problem: end.reason === "later" ? null : end.reason });
}
