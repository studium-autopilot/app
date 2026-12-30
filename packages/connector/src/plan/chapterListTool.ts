/**
 * `add_chapter_list`: an assistant gives a module without chapters its list, so that the Lernplan can plan it. The snapshot says
 * which modules those are (`AgentPlan.without`), and only an app that takes a list says so: its absence is the answer for an older
 * one, so nothing is queued that the app would refuse. The text is read here as the app reads it, and the answer names every
 * chapter as read, so the assistant can tell the student and sees a line it wrote wrong (docs/connector.md).
 */
import {
  MAX_OWN_CHAPTERS,
  MAX_OWN_PARTS,
  MAX_SOURCE,
  parseChapterText,
  truncate,
  type AgentSnapshot,
  type DraftChapter,
} from "@studium-autopilot/core";
import { instant } from "../format";
import type { PlanWrite, SnapshotRecord } from "../store";
import { ERRORS } from "../text";
import { resolveModules } from "../tools/modules";
import { toolError, type ToolOutcome } from "../tools/result";
import { compact, O, output, personal, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import { fitsOwnList, MAX_CHAPTER_TEXT_BYTES } from "./chapterListChange";
import { LIST_ERRORS, LIST_FIELD_TEXT, LIST_NEXT, LIST_TOOL_TEXT } from "./chapterListText";
import { readPlanChange } from "./planChange";
import { PLAN_WRITES_PER_DAY } from "./planStore";
import { PLAN_ERRORS } from "./planText";

const refused = (code: "invalid_argument" | "not_available", text: { message: string; hint: string }): ToolOutcome => ({
  ok: false,
  error: toolError(code, text),
});

type Found = { ok: true; code: string; semester: string } | { ok: false; outcome: ToolOutcome };

/** The module `word` names, when the Lernplan has no chapters for it, or why not. */
function missingModule(snapshot: AgentSnapshot, word: string): Found {
  const no = (outcome: ToolOutcome): Found => ({ ok: false, outcome });
  const without = snapshot.plan?.without;
  if (!without) return no(refused("not_available", LIST_ERRORS.unsupported));
  const filter = resolveModules([word], snapshot);
  if (!filter.ok) return no(filter);
  const codes = [...(filter.codes ?? [])];
  if (codes.length !== 1) return no(refused("invalid_argument", PLAN_ERRORS.severalModules(word, codes)));
  const code = codes[0] as string;
  const found = without.find((module) => module.code === code);
  if (found) return { ok: true, code, semester: found.semester };
  const missing = without.map((module) => module.code);
  const planned = snapshot.plan?.modules.some((module) => module.code === code);
  return no(
    refused("invalid_argument", planned ? LIST_ERRORS.hasChapters(code) : LIST_ERRORS.notMissing(code, missing)),
  );
}

const chapterRow = (chapter: DraftChapter, i: number, understood: number) =>
  compact({
    number: chapter.number ?? String(i + 1),
    title: chapter.title,
    pages: chapter.pages ?? undefined,
    minutes: chapter.minutes ?? undefined,
    parts: chapter.parts.length || undefined,
    understood: i < understood,
  });

function answer(
  written: PlanWrite,
  record: SnapshotRecord,
  now: number,
  module: string,
  chapters: readonly DraftChapter[],
  understood: number,
): ToolOutcome {
  switch (written.kind) {
    case "queued":
    case "unchanged": {
      const value = {
        status: written.kind,
        module,
        chapters: chapters.map((chapter, i) => chapterRow(chapter, i, understood)),
        waiting: written.waiting,
        expires: instant(written.expiresAt),
        next: LIST_NEXT.queued,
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
      return refused("invalid_argument", LIST_ERRORS.tooMany(chapters.length, MAX_OWN_CHAPTERS, MAX_OWN_PARTS));
    case "ended":
      return refused("not_available", ERRORS.connectionEnded);
  }
}

export const addChapterList: ToolDefinition = {
  name: "add_chapter_list",
  ...LIST_TOOL_TEXT.add_chapter_list,
  personal: true,
  plans: true,
  // It only fills a gap: it replaces and removes nothing, and the same call again writes nothing (`unchanged`).
  hints: { readOnly: false, destructive: false, idempotent: true },
  params: {
    module: { kind: "module", description: LIST_FIELD_TEXT.module },
    chapters: { kind: "text", maxBytes: MAX_CHAPTER_TEXT_BYTES, description: LIST_FIELD_TEXT.chapters },
    understood: {
      kind: "integer",
      min: 0,
      max: MAX_OWN_CHAPTERS,
      fallback: 0,
      description: LIST_FIELD_TEXT.understood,
    },
    source: { kind: "text", maxBytes: 4 * MAX_SOURCE, optional: true, description: LIST_FIELD_TEXT.source },
  },
  // The fields an agent acts on; `chapters` come back as read, so a line it wrote wrong shows.
  outputSchema: output({ as_of: O, status: S, next: S }, ["as_of", "status"]),
  async run(args, { record, plan, clock }) {
    const words = args.modules("module");
    if (!words.length) return refused("invalid_argument", LIST_ERRORS.module);
    if (words.length > 1) return refused("invalid_argument", PLAN_ERRORS.oneModule(words.length));
    const found = missingModule(record.snapshot, words[0] as string);
    if (!found.ok) return found.outcome;
    const text = args.text("chapters");
    const chapters = parseChapterText(text);
    if (!chapters.length) return refused("invalid_argument", LIST_ERRORS.noChapters);
    if (!fitsOwnList(chapters))
      return refused("invalid_argument", LIST_ERRORS.tooMany(chapters.length, MAX_OWN_CHAPTERS, MAX_OWN_PARTS));
    const understood = args.integer("understood");
    if (understood > chapters.length)
      return refused("invalid_argument", LIST_ERRORS.understood(understood, chapters.length));
    const source = truncate(args.text("source").trim(), MAX_SOURCE);
    const change = readPlanChange({
      v: 1,
      chapterList: {
        module: found.code,
        semester: found.semester,
        text,
        ...(understood ? { understood } : {}),
        ...(source ? { source } : {}),
      },
    });
    // The checks above make every change the reader takes; a refusal here is a bug, not the agent's.
    if (change === null) return { ok: false, error: toolError("internal", ERRORS.internal) };
    return answer(await plan.write(change), record, clock.now(), found.code, chapters, understood);
  },
};
