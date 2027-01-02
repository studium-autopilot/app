import { storeLifecycle } from "./storeLifecycle";
import { documentActions } from "./documentActions";
/**
 * The SQLite-backed `AppStore` (contract: `store.ts`). `createAppStore` returns at once with a not-ready snapshot, opens and
 * migrates the database, loads every table into memory and then serves snapshots from memory. Every action waits for that, so a
 * screen may call one right at launch (the `-saDemo` launch argument calls `saveUniLogin("demo", "demo")`).
 *
 * Refresh is single-flight: on its own at a launch, on a return and while the app is open, every 15 minutes and sooner after one
 * that had no connection (`ownRefreshes.ts`), on pull-to-refresh and the button, and from the background task with a 25 s budget
 * and rounds of the documents after it. Sync with the student's other devices (`syncWorks.ts`: iCloud, and our relay once the app has it) runs beside
 * it: at launch (a fresh install waits a little for it before the first start, so a student with another device skips that), in
 * the foreground, after own writes, in the background task and on another device's change.
 */
import { berlinToday, bundledCatalog, publishedCalendar, type ChapterList } from "@studium-autopilot/core";
import { worstCalendar } from "@studium-autopilot/demo";
import { NewerDatabaseError } from "../data/migrations";
import { adoptContainer, indexForSearch, refreshDocumentsView, settleMove } from "../services/documents";
import { openStorage, settleStorage } from "../services/documentStorage";
import { backgroundHold } from "../services/backgroundHold";
import { connectorIdle } from "../services/connector/idle";
import { clearAttachments } from "../services/mail";
import { askSystem } from "../services/notificationAnswer";
import { replanNotifications } from "../services/notifications";
import { openRuntime } from "../services/openRuntime";

import { sendProgrammeRequest } from "../services/programmeRequest";
import { runRefresh, type RefreshRequest } from "../services/refresh";
import { begun, threw, watch } from "../services/refreshStatus";
import { setDevice, setDevices, type AppStoreDeps, type Runtime } from "../services/runtime";
import { createSnapshotBuilder } from "../services/snapshot";
import * as planActions from "../services/planActions";

import type { RefreshOutcome } from "./connections";
import { connectorActions, connectorWork } from "./connectorActions";
import { learningActions, type Act } from "./learningActions";
import { loginActions } from "./loginActions";
import { mensaActions } from "./mensaActions";
import { mirrorActions, pushAfterRefresh } from "./mirrorActions";
import { ownRefreshes } from "./ownRefreshes";
import { relayActions } from "./relayActions";

import { running } from "./running";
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
   * task's time lasts (`services/backgroundRounds.ts`); `expired` fires when iOS ends the task early; `short`: it runs in
   * iOS's app refresh, 30 seconds at most.
   */
  backgroundRefresh(expired?: AbortSignal, short?: boolean): Promise<void>;
  /** Syncs with the other devices now and resolves when done (tests; the app syncs on its own, `syncWorks.ts`). */
  sync(): Promise<void>;
  close(): Promise<void>;
}

export function createAppStore(deps: AppStoreDeps & { autoRefresh?: boolean }): AppStoreHandle {
  const catalog = bundledCatalog();
  // The worst case of the demo (web harness only) adds days off of the longest names in the coming fortnight.
  const published =
    deps.demoVariant?.data === "worst"
      ? worstCalendar(publishedCalendar(), berlinToday(deps.clock))
      : publishedCalendar();
  const builder = createSnapshotBuilder(deps.clock, catalog, published);
  const listeners = new Set<() => void>();
  let rt: Runtime | null = null;
  let snapshot: AppSnapshot = builder.snapshot(null);
  let refreshing: Promise<RefreshOutcome> | null = null;
  /** "Datei hinzufügen" while it runs: a refresh or a move of the files waits for it, as it waits for them. */
  const adding = running();
  /** A sign-in or sign-out while it runs: a refresh waits for it, and then reads for the account that came out of it. */
  const changing = running();
  let runningScope: RefreshRequest["scope"] | null = null;
  /** Downloads started by a tap while they run: a move of the files waits for them. */
  const downloads = new Set<Promise<unknown>>();
  /** Resolves once no refresh, "Datei hinzufügen" or tapped download runs. */
  async function settled(): Promise<void> {
    while (refreshing || adding.now || downloads.size) await Promise.allSettled([refreshing, adding.now, ...downloads]);
  }
  /** Work started without waiting for it: a failure is reported, never an unhandled rejection. */
  const unawaited = (work: Promise<unknown>, step: string) =>
    void work.catch((error: unknown) => deps.onError?.(error, step));
  let runningRound = false;
  const hold = backgroundHold(deps.backgroundTime ?? null, (error) => deps.onError?.(error, "background"));
  /** The student left while a refresh ran and it had to stop; until the next one. */
  let cutOff = false;
  /** Refreshes waiting for a round to end: no next round starts. */
  let waiting = 0;

  const emit = () => {
    snapshot = builder.snapshot(rt);
    listeners.forEach((listener) => listener());
  };
  const { upload, checkIn, text } = connectorWork(emit, (error) => deps.onError?.(error, "connector"), builder);
  const chapterLists = (r: Runtime): readonly ChapterList[] => r.reference.chapterLists;
  /** Until the launch is done the snapshot stays not ready, so the first start doesn't show while the first sync merges. */
  let opened = false;
  const publish = () => void (opened && emit());
  const syncs = syncWorks(deps, {
    emit: publish,
    report: (error) => deps.onError?.(error, "sync"),
    merged: (r, merged) => afterMerge(r, merged),
  });

  /** The system's question about notifications stands over the app's screens, never over the splash. */
  const questionMayCome = () => ready.then(() => deps.questionMayCome?.());
  /** Einstellungen shows the system's answer once it is there; no screen waits for it. */
  const learnAnswer = async (r: Runtime) => void (r.notifications === "unknown" && (await askSystem(r)));

  async function init(): Promise<void> {
    // Every synced write (a stamp of the device's clock) asks for a sync a few seconds later.
    rt = await openRuntime({ ...deps, questionMayCome }, published, publish, () => {
      if (rt) syncs.schedule(rt);
    });
    await openStorage(rt);
    await clearAttachments(rt).catch(() => undefined);
    await planActions.moveOldTicks(rt);
    await adoptContainer(rt);
    await settleMove(rt);
    await refreshDocumentsView(rt);
    // A fresh install merges what the student's other devices hold before the first start, which a synced profile skips.
    if (!rt.user.onboarded) await within(syncs.run(rt), FIRST_SYNC_WAIT_MS);
    opened = true;
    own.expect(rt);
    emit();
    unawaited(learnAnswer(rt), "notifications");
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
  const own = ownRefreshes(
    deps,
    runtime,
    startRefresh,
    (r, startedAt) => syncs.background(r, startedAt),
    () => waiting > 0,
    () => cutOff,
  );

  /**
   * Resolves with the outcome of the refresh it started or joined. `watched`: the student asked for it (a pull, "Aktualisieren"),
   * so the sync note shows it, also when it joins one that started on its own; a sign-in's or the background's refresh shows none.
   */
  function startRefresh(r: Runtime, request: RefreshRequest, watched = false): Promise<RefreshOutcome> {
    if (changing.now) return changing.now.then(() => startRefresh(r, request, watched));
    // The first start's central-only fetch must not swallow the full refresh that setup or the login asks for: that one waits.
    if (refreshing && runningScope === "central" && request.scope !== "central")
      return refreshing.then(() => startRefresh(r, request, watched));
    // Nor a round of the background task, which reads the documents alone, any refresh but the next round: it waits, and the
    // rounds end (`ownRefreshes.ts`).
    if (refreshing && runningRound && !request.round) {
      waiting++;
      return refreshing.finally(() => waiting--).then(() => startRefresh(r, request, watched));
    }
    if (refreshing && watched) watch(r);
    if (refreshing) return refreshing;
    runningScope = request.scope;
    runningRound = request.round !== undefined;
    begun(r, request, watched);
    emit();
    const startedAt = deps.clock.now();
    // The first start's central-only fetch is not the refresh the 15 minutes are about: it never holds back a full one. Nor is a
    // later round of the background task: its first refresh counted.
    const counts = request.scope !== "central" && !request.round;
    if (counts) cutOff = false;
    // The background task's refresh has the task's own time and expiry: leaving the app stops only the others.
    const leaving = request.kind === "background" ? undefined : hold.signal();
    refreshing = hold
      .during(async () => {
        await adding.now;
        // Counted from its start, before any request, also when it throws (a full disk): ILIAS and Alma are never asked at every
        // launch. Until it ends it is unfinished; only a kill or a crash leaves it so (`ownRefreshes.ts`).
        if (counts)
          await setDevices(r, { lastRefreshAt: startedAt, unfinishedRefreshes: r.device.unfinishedRefreshes + 1 });
        let outcome: RefreshOutcome;
        try {
          // The files follow the student's choice of folder first; the sync never runs while they move.
          await settleStorage(r).catch((error: unknown) => deps.onError?.(error, "storage"));
          outcome = await runRefresh(
            r,
            leaving ? { ...request, leaving } : request,
            startedAt,
            () => builder.study(r),
            () => builder.snapshot(r).timetable,
          );
        } finally {
          hold.settled();
          // Stopped on leaving, it stays the one unfinished refresh: due at the next launch too, when iOS ends the app meanwhile.
          if (counts)
            await setDevice(r, "unfinishedRefreshes", leaving?.aborted ? 1 : 0).catch((error: unknown) =>
              deps.onError?.(error, "refresh"),
            );
        }
        writeWidgets(r);
        // iOS suspends the app in a moment: what is to be sent goes with the refresh that is due when the student comes back.
        if (leaving?.aborted) return outcome;
        // The background task's few seconds must carry the upload too; in the foreground nothing waits for it.
        const sent = upload(r);
        const copied = pushAfterRefresh(r, request, startedAt);
        // A "Mein Studiengang fehlt" that waited for a connection.
        const asked = sendProgrammeRequest(r).catch((error: unknown) => deps.onError?.(error, "programme-request"));
        // The student may leave right after the refresh: the uploads still go out.
        const out = hold.during(() => Promise.all([sent, copied, asked]));
        if (request.kind === "background") await out;
        else unawaited(out, "upload");
        unawaited(
          indexForSearch(r).then(() => text(r)),
          "search",
        );
        return outcome;
      })
      .finally(() => {
        refreshing = null;
        runningScope = null;
        runningRound = false;
        if (threw(r)) emit();
      });
    return refreshing;
  }

  /** Widgets read a timeline the app writes; after a refresh it covers the next week. */
  const { writeWidgets, settleFiles, afterMerge, onForeground, makeActOnDates } = storeLifecycle({
    deps,
    builder,
    emit,
    settled,
    unawaited,
    checkIn,
    syncForeground: (r) => syncs.foreground(r),
    autoRefresh: () => own.auto(true),
    runtime,
  });

  const act: Act =
    <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) =>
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
  const actOnDates = makeActOnDates(act);

  const actions: AppActions = {
    study: studyActions(act, actOnDates, {
      ...deps,
      onOnboarded: (r) => unawaited(startRefresh(r, { scope: "all", kind: "user" }), "refresh"),
    }),
    account: {
      ...loginActions(act, {
        changing,
        settled,
        syncs,
        refresh: (r) => unawaited(startRefresh(r, { scope: "all", kind: "user" }), "refresh"),
        datesChanged: async (r) => {
          await replanNotifications(r, () => builder.study(r)).catch((error: unknown) =>
            deps.onError?.(error, "notifications"),
          );
          writeWidgets(r);
        },
        chapterLists,
      }),
      refresh: act((r, scope = "all") => startRefresh(r, { scope, kind: "user" }, true)),
    },
    mail: mailActions(runtime, emit),
    documents: documentActions(act, {
      runtime,
      downloads,
      waitUntilIdle: async () => {
        const r = await runtime();
        while (refreshing || r.docs.storageSettling) await (refreshing ?? r.docs.storageSettling);
      },
      addingDone: async () => adding.now,
      toTheEnd: (work) => hold.during(work),
      holdAdding: adding.hold,
      toTheEnd: (work) => hold.during(work),
      unawaited,
    }),
    mensa: mensaActions(act),
    settings: settingsActions(act, {
      emit,
      writeWidgets,
      settleFiles,
      syncs: syncs.icloud,
      study: (r) => builder.study(r),
    }),
    learning: learningActions(
      act,
      runtime,
      (r) => builder.snapshot(r),
      (r) => builder.cards(r),
    ),
    connector: connectorActions(act, builder),
    mirror: mirrorActions(act),
    relay: relayActions(act, syncs.relay),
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
      cutOff = hold.returned() || cutOff;
      own.expect(r);
      emit();
      unawaited(learnAnswer(r), "notifications");
      await onForeground(r);
    },
    async background() {
      const r = await runtime();
      unawaited(hold.left(), "background");
      await hold.during(async () => {
        // A write still waiting for its sync goes out now: iOS may not run the app again for a while.
        await syncs.flush(r);
        // Unless the student is back already. The Windows window counts as in front while it is open, minimised too.
        if (!deps.inForeground()) syncs.rest();
        if (!r.user.onboarded) return;
        writeWidgets(r);
        // What was ticked or entered since the last refresh reaches the assistant (`contactPlan.ts` decides whether it goes now).
        await upload(r);
      });
    },
    backgroundRefresh: (expired, short) => own.background(expired, short),
    sync: async () => syncs.run(await runtime()),
    async close() {
      const r = await runtime();
      own.stop();
      syncs.close();
      await syncs.idle();
      await settled();
      await Promise.all([r.docs.indexing, r.mirror.pushing, connectorIdle(r)]);
      await r.docs.search.close();
      await r.db.close();
    },
  };
}
