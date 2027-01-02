/** Widget updates, storage settling, sync merge reaction, and foreground hooks for the app store. */
import { berlinToday, widgetSnapshot, type StudyData } from "@studium-autopilot/core";
import { settleStorage } from "../services/documentStorage";
import { countUnread } from "../services/mail";
import { replanNotifications } from "../services/notifications";
import type { AppStoreDeps, Runtime } from "../services/runtime";
import type { SnapshotBuilder } from "../services/snapshot";
import type { Merged } from "../services/sync/runSync";
import { widgetLearning } from "../services/widgetLearning";
import type { Act } from "./learningActions";
import { pushInForeground } from "./mirrorActions";

export interface StoreLifecycleDeps {
  deps: AppStoreDeps;
  builder: SnapshotBuilder;
  emit(): void;
  settled(): Promise<void>;
  unawaited(work: Promise<unknown>, step: string): void;
  checkIn(r: Runtime): Promise<unknown>;
  syncForeground(r: Runtime): Promise<unknown>;
  autoRefresh(): Promise<unknown>;
  runtime(): Promise<Runtime>;
}

export function storeLifecycle(d: StoreLifecycleDeps) {
  /** Before a student is set up, and again after the demo's end, the pages stand on a default programme: the widgets stay empty. */
  function writeWidgets(r: Runtime): void {
    if (!d.deps.widgets) return;
    const after = d.builder.snapshot(r);
    try {
      if (!r.user.onboarded) {
        const nothing = { generatedAt: d.deps.clock.now(), today: berlinToday(d.deps.clock), weeks: [], due: [] };
        d.deps.widgets(nothing, { plan: [], cards: [] }, r.device.colourSet);
        return;
      }
      d.deps.widgets(
        widgetSnapshot(after.study, after.timetable, d.deps.clock),
        widgetLearning(r, after, berlinToday(d.deps.clock), d.deps.clock.now()),
        r.device.colourSet,
      );
    } catch (error) {
      d.deps.onError?.(error, "widgets");
    }
  }

  async function settleFiles(r: Runtime): Promise<void> {
    await d.settled();
    await settleStorage(r).catch((error: unknown) => d.deps.onError?.(error, "storage"));
    d.emit();
  }

  async function afterMerge(r: Runtime, merged: Merged): Promise<void> {
    if (merged.data) for (const session of r.sync.learningSessions) void session.refresh();
    await replanNotifications(r, () => d.builder.study(r)).catch((error: unknown) =>
      d.deps.onError?.(error, "notifications"),
    );
    writeWidgets(r);
    if (merged.onboarded && d.deps.inForeground()) d.unawaited(d.autoRefresh(), "refresh");
  }

  async function onForeground(r: Runtime): Promise<void> {
    void d.checkIn(r);
    void d.syncForeground(r);
    await d.autoRefresh();
    // Unless the refresh asked already, once ILIAS took the login (`services/refresh.ts`); it holds up no login now.
    void countUnread(r);
    if (r.device.documentStorage.chosen !== null) await settleFiles(r);
    void pushInForeground(r);
  }

  function makeActOnDates(act: Act): Act {
    return <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) => {
      const run = act(work);
      return async (...args: A): Promise<R> => {
        const result = await run(...args);
        const r = await d.runtime();
        await replanNotifications(r, () => d.builder.study(r)).catch((error: unknown) =>
          d.deps.onError?.(error, "notifications"),
        );
        writeWidgets(r);
        return result;
      };
    };
  }

  return {
    writeWidgets,
    settleFiles,
    afterMerge,
    onForeground,
    makeActOnDates,
    study: (r: Runtime): StudyData => d.builder.study(r),
  };
}
