/** The documents' part of a refresh (`refresh.ts`), and what it tells the calendar's part that runs beside it. */
import type { SyncProgress, SyncReport } from "@studium-autopilot/uni";
import type { RefreshProblem } from "../state/connections";
import { publishDemoVersion } from "./demo";
import { refreshDocumentsView, runSync } from "./documents";
import { countUnread } from "./mail";
import { mostUrgent, problemOfSync } from "./problems";
import { chainedCounts, showProgress, step } from "./refreshStatus";
import type { Runtime } from "./runtime";
import type { UniAccess } from "./uniAccess";

const VIEW_INTERVAL_MS = 3_000;

const unknownItemsOf = (report: SyncReport) =>
  Object.values(report.unknownTypes).reduce((sum, count) => sum + count, 0);

export interface DocumentStepResult {
  problem: RefreshProblem | null;
  report: SyncReport | null;
  downloads: number;
  unknownItems: number;
}

export const NO_DOCUMENTS: DocumentStepResult = { problem: null, report: null, downloads: 0, unknownItems: 0 };

/**
 * Every course page due was read: no problem at ILIAS, and none left for later when the time ran out. Files may still be. A run
 * out of time before its first page knows of none left, so one it read must show that it asked.
 */
export const coursesRead = ({ problem, report }: DocumentStepResult): boolean =>
  problem === null && report !== null && report.listed > 0 && report.pending.containers === 0;

/**
 * What the documents found at ILIAS, for a part beside them that would ask it anew: whether it answered, or that there is no way
 * to it. A new calendar link waits for `known`, or a closed network would cost its wait twice.
 */
export interface IliasFound {
  known: Promise<void>;
  problem: "vpn-required" | "offline" | null;
  tell(problem: RefreshProblem | null): void;
}

/** `asked`: the documents ask ILIAS in this run, beside the feeds. */
export function iliasFound(asked: boolean): IliasFound {
  let told = () => undefined as void;
  const found: IliasFound = {
    known: asked ? new Promise((resolve) => (told = resolve)) : Promise.resolve(),
    problem: null,
    tell(problem) {
      if (problem === "vpn-required" || problem === "offline") found.problem ??= problem;
      told();
    },
  };
  return found;
}

export async function documentStep(
  rt: Runtime,
  { access, ilias }: { access: UniAccess | null; ilias: IliasFound },
  budgetMs: number,
  signal: AbortSignal | null,
): Promise<DocumentStepResult> {
  // While the files move between the device and iCloud Drive, a sync would take moved files for deleted ones.
  if (!access || rt.device.documentStorage.moving) return NO_DOCUMENTS;
  step(rt, "documents");
  let shownAt = rt.deps.clock.now();
  let files = 0;
  // The demo's second sync (`publishDemoVersion`) counts on from the first.
  const counts = chainedCounts();
  const onProgress = (p: SyncProgress) => {
    showProgress(rt, counts.of(p));
    // The university took the password just now: the mail server may be asked with it, too, while the documents still load.
    if (p.listed > 0) ilias.tell(null);
    if (access.passwordTaken()) void countUnread(rt, true);
    // The first new file shows at once, a long first sync's as they arrive, never only at the end.
    const first = files === 0 && p.downloaded > 0;
    files = p.downloaded;
    if (first || rt.deps.clock.now() - shownAt >= VIEW_INTERVAL_MS) {
      shownAt = rt.deps.clock.now();
      void refreshDocumentsView(rt).then(
        () => rt.changed(),
        () => undefined,
      );
    }
  };
  const sync = async () => {
    const report = await runSync(rt, access.client, budgetMs, onProgress, signal);
    ilias.tell(problemOfSync(report));
    counts.ended(report);
    return report;
  };
  const report = await sync();
  const demoReport = await publishDemoVersion(rt, report, sync);
  await refreshDocumentsView(rt);
  return {
    problem: mostUrgent([problemOfSync(report), demoReport && problemOfSync(demoReport)]),
    report,
    downloads: report.downloaded + (demoReport?.downloaded ?? 0),
    unknownItems: unknownItemsOf(report) + (demoReport ? unknownItemsOf(demoReport) : 0),
  };
}
