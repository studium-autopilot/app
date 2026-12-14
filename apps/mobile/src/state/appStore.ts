/**
 * The SQLite-backed `AppStore` (contract: `store.ts`). `createAppStore` returns at once with a not-ready snapshot, opens and
 * migrates the database, loads every table into memory and then serves snapshots from memory. Every action waits for that, so a
 * screen may call one right at launch (the `-saDemo` launch argument calls `saveUniLogin("demo", "demo")`).
 *
 * Refresh is single-flight: on app start in the foreground and when the app comes to the foreground (at most every 15 minutes,
 * once more at the launch after one killed on the way), on pull-to-refresh and the button, from the background task with a
 * 25 s budget and rounds of the documents after it, and in the Windows app every 15 minutes while it runs. Sync with the student's other devices (`syncWorks.ts`: iCloud, and our relay once the app has it) runs beside
 * it: at launch (a fresh install waits a little for it before the first start, so a student with another device skips that), in
 * the foreground, after own writes, in the background task and on another device's change.
 */
import { berlinToday, bundledCatalog, publishedCalendar, widgetSnapshot, type ChapterList } from "@studium-autopilot/core";
import { worstCalendar } from "@studium-autopilot/demo";
import { recoverAfterLaunch } from "@studium-autopilot/uni";
import { NewerDatabaseError } from "../data/migrations";
import {
  adoptContainer,
  downloadOne,
  indexForSearch,
  prepareFile,
  preparePath,
  refreshDocumentsView,
  searchFiles,
} from "../services/documents";
import { openStorage, settleStorage } from "../services/documentStorage";
import { connectorIdle } from "../services/connector/idle";
import { clearAttachments } from "../services/mail";
import { chooseCanteen, loadMensa } from "../services/mensa";
import { replanNotifications } from "../services/notifications";
import { openRuntime } from "../services/openRuntime";
import { addOwnFiles, listOwnFiles } from "../services/ownFiles";
import { isRefreshProblem, withClosed } from "../services/problems";
import { sendProgrammeRequest } from "../services/programmeRequest";
import { runRefresh, type RefreshRequest } from "../services/refresh";
import { watch } from "../services/refreshStatus";
import { accessOf, setDevice, setDevices, type AppStoreDeps, type Runtime } from "../services/runtime";
import { createSnapshotBuilder } from "../services/snapshot";
import * as planActions from "../services/planActions";
import * as study from "../services/studyActions";
import { widgetLearning } from "../services/widgetLearning";
import type { Merged } from "../services/sync/runSync";
import type { RefreshOutcome } from "./connections";
import { connectorActions, connectorWork } from "./connectorActions";
import { learningActions, type Act } from "./learningActions";
import { loginActions } from "./loginActions";
import { mirrorActions, pushAfterRefresh, pushInForeground } from "./mirrorActions";
import { ownRefreshes } from "./ownRefreshes";
import { relayActions } from "./relayActions";
import { seenActions } from "./seenActions";
import { settingsActions } from "./settingsActions";
import { mailActions } from "./mailActions";
import { studyActions } from "./studyActions";
import { syncWorks } from "./syncWorks";
import { FIRST_SYNC_WAIT_MS, within } from "./within";
import type { AppActions, AppSnapshot, AppStore } from "./store";

export type { AppStoreDeps } from "../services/runtime";



export interface AppStoreHandle extends AppStore {
  /** Resolves once the database is open and loaded (or rejects when it can't be opened). */
  readonly ready: Promise<void>;
  /** AppState became "active": new day → new snapshot; refresh when the last one is 15 minutes old. */
  foreground(): Promise<void>;
  /** AppState became "background": the widgets take what was studied and ticked since the last write. */
  background(): Promise<void>;
  /**
   * The expo-background-task run: one refresh within about 25 seconds, then rounds of the documents while some are left and the
   * task's time lasts (`services/backgroundRounds.ts`); `expired` fires when iOS ends the task early.
   */
  backgroundRefresh(expired?: AbortSignal): Promise<void>;
  /** Syncs with the other devices now and resolves when done (tests; the app syncs on its own, `syncWorks.ts`). */
  sync(): Promise<void>;
  close(): Promise<void>;
}

export function createAppStore(deps: AppStoreDeps & { autoRefresh?: boolean }): AppStoreHandle {
  const catalog = bundledCatalog();
  // The worst case of the demo (web harness only) adds days off of the longest names in the coming fortnight.
  const published = deps.demoVariant?.data === "worst" ? worstCalendar(publishedCalendar(), berlinToday(deps.clock)) : publishedCalendar();
  const builder = createSnapshotBuilder(deps.clock, catalog, published);
  const listeners = new Set<() => void>();
  let rt: Runtime | null = null;
  let snapshot: AppSnapshot = builder.snapshot(null);
  let refreshing: Promise<RefreshOutcome> | null = null;
  /** "Datei hinzufügen" while it runs: a refresh or a move of the files waits for it, as it waits for them. */
  let adding: Promise<unknown> | null = null;
  let runningScope: RefreshRequest["scope"] | null = null;
  /** Downloads started by a tap while they run: a move of the files waits for them. */
  const downloads = new Set<Promise<unknown>>();
  /** Resolves once no refresh, "Datei hinzufügen" or tapped download runs. */
  async function settled(): Promise<void> {
    while (refreshing || adding || downloads.size) await Promise.allSettled([refreshing, adding, ...downloads]);
  }
  /** Work started without waiting for it: a failure is reported, never an unhandled rejection. */
  const unawaited = (work: Promise<unknown>, step: string) => void work.catch((error: unknown) => deps.onError?.(error, step));
  let runningRound = false;
  /** Refreshes waiting for a round to end: no next round starts. */
  let waiting = 0;

  const emit = () => {
    snapshot = builder.snapshot(rt);
    listeners.forEach((listener) => listener());
  };
  const { upload, checkIn, text } = connectorWork(emit, (error) => deps.onError?.(error, "connector"), (r) => builder.snapshot(r));
  const chapterLists = (r: Runtime): readonly ChapterList[] => r.reference.chapterLists;
  /** Until the launch is done the snapshot stays not ready, so the first start doesn't show while the first sync merges. */
  let opened = false;
  const syncs = syncWorks(deps, {
    emit: () => opened && emit(),
    report: (error) => deps.onError?.(error, "sync"),
    merged: (r, merged) => afterMerge(r, merged),
  });

  async function init(): Promise<void> {
    // Every synced write (a stamp of the device's clock) asks for a sync a few seconds later.
    rt = await openRuntime(deps, published, emit, () => {
      if (rt) syncs.schedule(rt);
    });
    await openStorage(rt);
    await recoverAfterLaunch(rt.documentStore, deps.files, deps.clock);
    await clearAttachments(rt).catch(() => undefined);
    await planActions.moveOldTicks(rt);
    await adoptContainer(rt);
    await refreshDocumentsView(rt);
    // A fresh install merges what the student's other devices hold before the first start, which a synced profile skips.
    if (!rt.user.onboarded) await within(syncs.run(rt), FIRST_SYNC_WAIT_MS);
    opened = true;
    emit();
    syncs.listen(rt);
    // A background launch runs only the task's refresh: an auto refresh started here would win the single flight, and the
    // task would join a refresh with the foreground's budget and without notifications for new documents.
    if (deps.inForeground()) unawaited(onForeground(rt), "refresh");
    own.watch();
  }
  const ready = init().catch((error: unknown) => {
    deps.onError?.(error, "open");
    snapshot = { ...builder.snapshot(null), failed: error instanceof NewerDatabaseError ? "newer-data" : "storage" };
    listeners.forEach((listener) => listener());
    throw error;
  });

  const runtime = async (): Promise<Runtime> => {
    await ready;
    if (!rt) throw new Error("store not loaded");
    return rt;
  };
  const own = ownRefreshes(deps, runtime, startRefresh, (r, startedAt) => syncs.background(r, startedAt), () => waiting > 0);

  /**
   * Resolves with the outcome of the refresh it started or joined. `watched`: the student asked for it (a pull, "Aktualisieren"),
   * so the sync note shows it, also when it joins one that started on its own; a sign-in's or the background's refresh shows none.
   */
  function startRefresh(r: Runtime, request: RefreshRequest, watched = false): Promise<RefreshOutcome> {
    // The first start's central-only fetch must not swallow the full refresh that setup or the login asks for: that one waits.
    // It runs also when the one before it threw: the student asked for it, and only its own run ends their note.
    const after = () => startRefresh(r, request, watched);
    if (refreshing && runningScope === "central" && request.scope !== "central") return refreshing.then(after, after);
    // Nor a round of the background task, which reads the documents alone, any refresh but the next round: it waits, and the
    // rounds end (`ownRefreshes.ts`).
    if (refreshing && runningRound && !request.round) {
      waiting++;
      return refreshing.finally(() => waiting--).then(after, after);
    }
    if (refreshing && watched) watch(r);
    if (refreshing) return refreshing;
    runningScope = request.scope;
    runningRound = request.round !== undefined;
    // Running from the request on, in the snapshot too: nothing that waits for the refresh (the screenshot run's ready signal, after
    // the demo sign-in or at a launch) sees an idle app before it has started.
    r.refresh = { ...r.refresh, running: true, step: null, progress: null, connected: false, downloaded: 0, runs: r.refresh.runs + 1, counted: false, watched, outcome: null };
    emit();
    const startedAt = deps.clock.now();
    // The first start's central-only fetch is not the refresh the 15 minutes are about: it never holds back a full one. Nor is a
    // later round of the background task: its first refresh counted.
    const counts = request.scope !== "central" && !request.round;
    refreshing = (async () => {
      await adding;
      // Counted from its start, before any request, also when it throws (a full disk): ILIAS and Alma are never asked at every
      // launch. Until it ends it is unfinished; only a kill or a crash leaves it so (`ownRefreshes.ts`).
      if (counts) await setDevices(r, { lastRefreshAt: startedAt, unfinishedRefreshes: r.device.unfinishedRefreshes + 1 });
      let outcome: RefreshOutcome;
      try {
        // The files follow the student's choice of folder first; the sync never runs while they move.
        await settleStorage(r).catch((error: unknown) => deps.onError?.(error, "storage"));
        outcome = await runRefresh(r, request, () => builder.study(r), () => builder.snapshot(r).timetable);
      } finally {
        if (counts) await setDevice(r, "unfinishedRefreshes", 0).catch((error: unknown) => deps.onError?.(error, "refresh"));
      }
      writeWidgets(r);
      // The background task's few seconds must carry the upload too; in the foreground nothing waits for it.
      const sent = upload(r);
      const copied = pushAfterRefresh(r, request, startedAt);
      // A "Mein Studiengang fehlt" that waited for a connection.
      const asked = sendProgrammeRequest(r).catch((error: unknown) => deps.onError?.(error, "programme-request"));
      if (request.kind === "background") await Promise.all([sent, copied, asked]);
      unawaited(indexForSearch(r).then(() => text(r)), "search");
      return outcome;
    })().finally(() => {
      refreshing = null;
      runningScope = null;
      runningRound = false;
      // Still running: it threw before `runRefresh` could end it (a storage error at its start). Nothing came, and the sync note,
      // the only sign of a pulled refresh, says so; the last run's problem stays, as it is still the last known state.
      if (r.refresh.running) {
        r.refresh = { ...r.refresh, running: false, step: null, progress: null, outcome: r.refresh.outcome ?? "threw" };
        emit();
      }
    });
    return refreshing;
  }

  /** Widgets read a timeline the app writes; after a refresh it covers the next week. */
  function writeWidgets(r: Runtime): void {
    if (!deps.widgets) return;
    const after = builder.snapshot(r);
    try {
      deps.widgets(widgetSnapshot(after.study, after.timetable, deps.clock), widgetLearning(r, after, berlinToday(deps.clock), deps.clock.now()), r.device.colourSet);
    } catch (error) {
      deps.onError?.(error, "widgets");
    }
  }

  /** Between refreshes too, never during one: a move that waited for iCloud goes on, and iCloud Drive off or full shows. */
  async function settleFiles(r: Runtime): Promise<void> {
    await settled();
    await settleStorage(r).catch((error: unknown) => deps.onError?.(error, "storage"));
    emit();
  }

  /** Another device's data arrived: reminders and widgets follow, an open session plans again, a synced first start refreshes. */
  async function afterMerge(r: Runtime, merged: Merged): Promise<void> {
    if (merged.data) for (const session of r.learningSessions) void session.refresh();
    await replanNotifications(r, builder.study(r)).catch((error: unknown) => deps.onError?.(error, "notifications"));
    writeWidgets(r);
    if (merged.onboarded && deps.inForeground()) unawaited(own.auto(), "refresh");
  }

  async function onForeground(r: Runtime): Promise<void> {
    void checkIn(r);
    void syncs.foreground(r);
    await own.auto();
    if (r.device.documentStorage.chosen !== null) await settleFiles(r);
    void pushInForeground(r);
  }

  /** Runs an action on the loaded runtime and publishes the new snapshot. */
  const act: Act = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const r = await runtime();
      try {
        return await work(r, ...args);
      } finally {
        emit();
      }
    };

  /**
   * An action on the dates the student sees: once the snapshot is out, reminders and widgets follow at once instead of at the next
   * refresh, so a ticked or hidden deadline doesn't ring tomorrow and an unfollowed group's dates leave the widgets.
   */
  const actOnDates = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) => {
    const run = act(work);
    return async (...args: A): Promise<R> => {
      const result = await run(...args);
      const r = await runtime();
      await replanNotifications(r, builder.study(r)).catch((error: unknown) => deps.onError?.(error, "notifications"));
      writeWidgets(r);
      return result;
    };
  };

  const actions: AppActions = {
    completeOnboarding: act(async (r, input) => {
      // Demo mode, entered from the first start's login sheet, has already set up the demo student; the sheet then closes
      // with the first-start answers, which must not replace the demo profile.
      if (r.user.onboarded) return;
      await study.completeFirstStart(r, input.studyStart, input.track);
      unawaited(startRefresh(r, { scope: "all", kind: "user" }), "refresh");
    }),
    ...studyActions(act, actOnDates, deps),

    ...loginActions(act, {
      settled,
      syncs,
      refresh: (r) => unawaited(startRefresh(r, { scope: "all", kind: "user" }), "refresh"),
      datesChanged: async (r) => {
        await replanNotifications(r, builder.study(r)).catch((error: unknown) => deps.onError?.(error, "notifications"));
        writeWidgets(r);
      },
      chapterLists,
    }),
    refresh: act((r, scope = "all") => startRefresh(r, { scope, kind: "user" }, true)),
    ...mailActions(runtime, emit),
    downloadDocument: act(async (r, id) => {
      // Never while the files move: the file would land in the folder being emptied.
      await r.storageSettling;
      const access = accessOf(r, "user");
      if (!access) return "no-login";
      const running = downloadOne(r, access.client, id);
      downloads.add(running);
      const outcome = await running.finally(() => downloads.delete(running));
      // A closed network here is ILIAS's; one the last refresh found closed too stays named.
      const closed = outcome === "vpn-required" ? withClosed(r.refresh.problem === "vpn-required" ? r.refresh.closed : null, "ilias") : null;
      if (isRefreshProblem(outcome)) r.refresh = { ...r.refresh, problem: outcome, closed };
      unawaited(indexForSearch(r), "search");
      return outcome;
    }),
    // Not an `act`: a search changes nothing, so it publishes no snapshot.
    searchDocuments: async (query) => searchFiles(await runtime(), query),
    // Not an `act` either: an evicted file arriving from iCloud changes nothing the screens show.
    prepareFile: async (id) => prepareFile(await runtime(), id),
    // Own files aren't in the snapshot either: the module page asks again after adding.
    ownFiles: async (code) => listOwnFiles(await runtime(), code),
    addOwnFiles: async (code, files) => {
      const r = await runtime();
      // Never alongside a refresh or a move of the files: a download checks a name and then moves onto it, as adding does, and a
      // move to iCloud Drive could walk past the new file.
      while (refreshing || r.storageSettling) await (refreshing ?? r.storageSettling);
      const run = addOwnFiles(r, code, files);
      const held: Promise<unknown> = run.catch(() => undefined).finally(() => {
        if (adding === held) adding = null;
      });
      adding = held;
      return run;
    },
    prepareOwnFile: async (path) => preparePath(await runtime(), path),
    ...seenActions(act),
    loadMensa: act((r, canteen, force = false) => loadMensa(r, canteen ?? r.device.mensa.canteen, force)),
    chooseCanteen: act((r, canteen) => chooseCanteen(r, canteen)),

    ...settingsActions(act, { emit, writeWidgets, settleFiles, syncs: syncs.icloud, notifier: deps.notifier, study: (r) => builder.study(r) }),
    ...learningActions(act, runtime),
    ...connectorActions(act, (r) => builder.snapshot(r)),
    ...mirrorActions(act),
    ...relayActions(act, syncs.relay),
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    actions,
    ready,
    async foreground() {
      const r = await runtime();
      emit();
      await onForeground(r);
    },
    async background() {
      const r = await runtime();
      // A write still waiting for its sync goes out now: iOS may not run the app again for a while.
      await syncs.flush(r);
      if (!r.user.onboarded) return;
      writeWidgets(r);
      // What was ticked or entered since the last refresh reaches the assistant (`contactPlan.ts` decides whether it goes now).
      await upload(r);
    },
    backgroundRefresh: (expired) => own.background(expired),
    sync: async () => syncs.run(await runtime()),
    async close() {
      const r = await runtime();
      own.stop();
      syncs.close();
      await syncs.idle();
      await settled();
      await Promise.all([r.indexing, r.mirrorPushing, connectorIdle(r)]);
      await r.search.close();
      await r.db.close();
    },
  };
}
