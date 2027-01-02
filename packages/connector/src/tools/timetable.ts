/**
 * `timetable`: lessons in a range with their changes, or only the changes from today on. The snapshot holds the days it names
 * (`agentKnown`); a range beyond them says so instead of looking empty. The changes are the official ones; with `changes_only`, the
 * lessons fellow students report otherwise come beside them as `unofficial`, never mixed in.
 */
import { addDays, agentKnown, berlinToday, daysBetween } from "@studium-autopilot/core";
import { elsewhereNote } from "../notes";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, moduleNames, resolveModules } from "./modules";
import { fitGroups } from "./result";
import { A, B, changeRow, compact, lessonRow, noteOf, O, output, personal, S } from "./rows";
import type { ToolDefinition } from "./types";

export const timetable: ToolDefinition = {
  name: "timetable",
  ...TOOL_TEXT.timetable,
  personal: true,
  params: {
    from: { kind: "day", description: FIELD_TEXT.from },
    days: { kind: "integer", min: 1, max: 70, fallback: 7, description: FIELD_TEXT.timetableDays },
    module: { kind: "module", description: FIELD_TEXT.module },
    changes_only: { kind: "boolean", description: FIELD_TEXT.changesOnly },
  },
  outputSchema: output(
    { as_of: O, from: S, to: S, lessons: A, changes: A, unofficial: A, note: S, clamped: B, truncated: B, next: S },
    ["as_of"],
  ),
  run(args, { record, clock }) {
    const snapshot = record.snapshot;
    const filter = resolveModules(args.modules("module"), snapshot);
    if (!filter.ok) return filter;
    const today = berlinToday(clock);
    const changes = snapshot.changes.filter((change) => matches(filter.codes, change.module));
    const names = moduleNames(snapshot);
    if (args.flag("changes_only")) {
      const open = changes.filter((change) => change.date >= today).map(changeRow);
      const unofficial = snapshot.lessons
        .filter((lesson) => lesson.unofficial && lesson.date >= today && matches(filter.codes, lesson.module))
        .map((lesson) => lessonRow(lesson, names));
      return {
        ok: true,
        value: personal(record, clock.now(), { changes: open, ...(unofficial.length ? { unofficial } : {}) }),
      };
    }
    const from = args.day("from") ?? today;
    const to = addDays(from, args.integer("days") - 1);
    const known = agentKnown(snapshot).lessons;
    const lessons = snapshot.lessons
      .filter((lesson) => lesson.date >= from && lesson.date <= to && matches(filter.codes, lesson.module))
      .map((lesson) => lessonRow(lesson, names));
    const body = compact({
      from,
      to,
      lessons,
      changes: changes.filter((change) => change.date >= from && change.date <= to).map(changeRow),
      note: noteOf(
        from < known.from || to > known.to ? NEXT.known(known.from, known.to) : undefined,
        elsewhereNote(snapshot.profile.programme.id),
      ),
      clamped: args.clamped,
    });
    const value = fitGroups<{ date: string }>(
      personal(record, clock.now(), body),
      "lessons",
      (lesson) => lesson.date,
      (day) => NEXT.rest("timetable", `from=${day} days=${daysBetween(day, to) + 1}`),
    );
    return { ok: true, value };
  },
};
