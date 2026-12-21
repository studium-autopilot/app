/**
 * `update_study_plan`: an assistant ticks or unticks chapters of one module as understood and sets the share, for the student's
 * app to apply. The tool opens the snapshot to check what it writes: the module resolves as the reading tools resolve it, every
 * id must be one of that module's chapter rows (`chapterLookup.ts`), and module and semester come from the snapshot, so the
 * change names exact chapter keys. Anything it can't check stores nothing. The change passes the app's own reader
 * (`readPlanChange`) before it is sealed, so nothing is queued that the app would refuse (docs/connector.md › Inbox › plan).
 */
import { MAX_CHAPTER_IDS, type AgentShare, type AgentSnapshot } from "@studium-autopilot/core";
import { MAX_SEALED_PLAN_BYTES } from "../client/contract";
import { instant } from "../format";
import type { PlanWrite, SnapshotRecord } from "../store";
import { ERRORS } from "../text";
import { resolveModules } from "../tools/modules";
import { toolError, type ToolOutcome } from "../tools/result";
import { I, O, output, personal, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import { lookUpChapters } from "./chapterLookup";
import { AGENT_SHARES, readPlanChange } from "./planChange";
import { PLAN_WRITES_PER_DAY } from "./planStore";
import { PLAN_ERRORS, PLAN_FIELD_TEXT, PLAN_NEXT, PLAN_TOOL_TEXT } from "./planText";

const SHARES = AGENT_SHARES.map(String);

const invalid = (text: { message: string; hint: string }): ToolOutcome => ({
  ok: false,
  error: toolError("invalid_argument", text),
});

interface Ticks {
  module: string;
  semester: string;
  understood: string[];
  notUnderstood: string[];
  already: { understood: number; notUnderstood: number };
}

/** The one planned module `word` names and the ids among its chapter rows, or why not. */
function ticksOf(
  snapshot: AgentSnapshot,
  word: string,
  understood: readonly string[],
  notUnderstood: readonly string[],
): { ok: true; ticks: Ticks } | { ok: false; outcome: ToolOutcome } {
  const filter = resolveModules([word], snapshot);
  if (!filter.ok) return { ok: false, outcome: filter };
  const codes = [...(filter.codes ?? [])];
  if (codes.length !== 1) return { ok: false, outcome: invalid(PLAN_ERRORS.severalModules(word, codes)) };
  const code = codes[0] as string;
  const planned = snapshot.plan?.modules.find((module) => module.code === code);
  if (!planned)
    return { ok: false, outcome: { ok: false, error: toolError("not_available", PLAN_ERRORS.notPlanned(code)) } };
  // Left out by the upload's row budget: opening the app uploads the same again, so only the app can tick them.
  if (planned.chaptersLeftOut)
    return { ok: false, outcome: { ok: false, error: toolError("not_available", PLAN_ERRORS.chaptersLeftOut(code)) } };
  if (!planned.chapterList || !planned.semester)
    return { ok: false, outcome: { ok: false, error: toolError("not_available", PLAN_ERRORS.noChapterRows(code)) } };
  const found = lookUpChapters(planned.chapterList, understood, notUnderstood);
  if (!found.ok) {
    const text =
      found.kind === "both"
        ? PLAN_ERRORS.idInBoth(found.id)
        : PLAN_ERRORS.unknownChapters(code, found.problems, found.suggestions);
    return {
      ok: false,
      outcome: { ok: false, error: toolError(found.kind === "both" ? "invalid_argument" : "unknown_chapter", text) },
    };
  }
  return {
    ok: true,
    ticks: {
      module: code,
      semester: planned.semester,
      understood: found.understood,
      notUnderstood: found.notUnderstood,
      already: found.already,
    },
  };
}

function answer(
  written: PlanWrite,
  record: SnapshotRecord,
  now: number,
  ticks: Ticks | null,
  share: string,
  already: boolean,
): ToolOutcome {
  switch (written.kind) {
    case "queued":
    case "unchanged": {
      const value = {
        status: written.kind,
        ...(ticks ? { module: ticks.module, understood: ticks.understood, not_understood: ticks.notUnderstood } : {}),
        ...(share ? { share } : {}),
        already: {
          understood: ticks?.already.understood ?? 0,
          not_understood: ticks?.already.notUnderstood ?? 0,
          share: already,
        },
        waiting: written.waiting,
        expires: instant(written.expiresAt),
        next: PLAN_NEXT.queued,
      };
      return { ok: true, value: personal(record, now, value) };
    }
    case "full":
      return { ok: false, error: toolError("changes_waiting", PLAN_ERRORS.changesWaiting(written.waiting)) };
    case "limited":
      return {
        ok: false,
        error: toolError("rate_limited", PLAN_ERRORS.plansToday(PLAN_WRITES_PER_DAY, written.retryAfter), {
          retry_after: written.retryAfter,
        }),
      };
    case "busy":
      return { ok: false, error: toolError("rate_limited", PLAN_ERRORS.planBusy, { retry_after: 1 }) };
    case "tooLarge":
      return invalid(PLAN_ERRORS.planTooLarge(written.bytes, MAX_SEALED_PLAN_BYTES));
    case "ended":
      return { ok: false, error: toolError("not_available", ERRORS.connectionEnded) };
  }
}

export const updateStudyPlan: ToolDefinition = {
  name: "update_study_plan",
  ...PLAN_TOOL_TEXT.update_study_plan,
  personal: true,
  plans: true,
  // It removes ticks and replaces a setting, so clients may ask first; the same call again writes nothing (`unchanged`).
  hints: { readOnly: false, destructive: true, idempotent: true },
  params: {
    module: { kind: "module", description: PLAN_FIELD_TEXT.module },
    understood: { kind: "chapterIds", description: PLAN_FIELD_TEXT.understood },
    not_understood: { kind: "chapterIds", description: PLAN_FIELD_TEXT.notUnderstood },
    share: { kind: "choice", values: SHARES, fallback: "", description: PLAN_FIELD_TEXT.share },
  },
  // The fields an agent acts on; the others (module, understood, not_understood, share, already, expires) echo what it sent.
  outputSchema: output({ as_of: O, status: S, waiting: I, next: S }, ["as_of", "status"]),
  async run(args, { record, plan, clock }) {
    const words = args.modules("module");
    const understood = args.chapterIds("understood");
    const notUnderstood = args.chapterIds("not_understood");
    const share = args.choice("share");
    const ids = understood.length + notUnderstood.length;
    if (ids === 0) {
      if (words.length) return invalid(PLAN_ERRORS.moduleWithoutIds);
      if (share === "") return invalid(PLAN_ERRORS.nothingToChange);
    } else {
      if (!words.length) return invalid(PLAN_ERRORS.moduleForIds);
      if (words.length > 1) return invalid(PLAN_ERRORS.oneModule(words.length));
      if (ids > MAX_CHAPTER_IDS) return invalid(PLAN_ERRORS.tooManyIds(ids, MAX_CHAPTER_IDS));
      const both = understood.find((id) => notUnderstood.includes(id));
      if (both !== undefined) return invalid(PLAN_ERRORS.idInBoth(both));
    }
    const snapshot = record.snapshot;
    let ticks: Ticks | null = null;
    if (ids > 0) {
      const found = ticksOf(snapshot, words[0] as string, understood, notUnderstood);
      if (!found.ok) return found.outcome;
      ticks = found.ticks;
    }
    const shareValue: AgentShare | undefined = share === "" ? undefined : (Number(share) as AgentShare);
    const change = readPlanChange({
      v: 1,
      ...(ticks ? { module: ticks.module, semester: ticks.semester } : {}),
      ...(ticks?.understood.length ? { understood: ticks.understood } : {}),
      ...(ticks?.notUnderstood.length ? { notUnderstood: ticks.notUnderstood } : {}),
      ...(shareValue !== undefined ? { share: shareValue } : {}),
    });
    // The checks above make every change the reader takes; a refusal here is a bug, not the agent's.
    if (change === null) return { ok: false, error: toolError("internal", ERRORS.internal) };
    const settings = snapshot.plan?.settings;
    const shareAlready = shareValue !== undefined && settings !== undefined && settings.share === shareValue;
    return answer(await plan.write(change), record, clock.now(), ticks, share, shareAlready);
  },
};
