/** `dates`: deadlines, exams, registration windows and events touching a range, done ones only on request. */
import { addDays, agentKnown, berlinToday, daysBetween } from "@studium-autopilot/core";
import { elsewhereNote } from "../notes";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, resolveModules } from "./modules";
import { fitGroups } from "./result";
import { A, B, compact, dateRow, noteOf, O, output, personal, S, span } from "./rows";
import type { ToolDefinition } from "./types";

const KINDS = ["all", "deadline", "exam", "registration", "event"] as const;

export const dates: ToolDefinition = {
  name: "dates",
  ...TOOL_TEXT.dates,
  personal: true,
  params: {
    kind: { kind: "choice", values: KINDS, fallback: "all", description: FIELD_TEXT.kind },
    from: { kind: "day", description: FIELD_TEXT.from },
    days: { kind: "integer", min: 1, max: 230, fallback: 30, description: FIELD_TEXT.datesDays },
    module: { kind: "module", description: FIELD_TEXT.module },
    include_done: { kind: "boolean", description: FIELD_TEXT.includeDone },
  },
  outputSchema: output({ as_of: O, from: S, to: S, dates: A, note: S, clamped: B, truncated: B, next: S }, [
    "as_of",
    "from",
    "to",
  ]),
  run(args, { record, clock }) {
    const snapshot = record.snapshot;
    const filter = resolveModules(args.modules("module"), snapshot);
    if (!filter.ok) return filter;
    const kind = args.choice("kind");
    const withDone = args.flag("include_done");
    const from = args.day("from") ?? berlinToday(clock);
    const to = addDays(from, args.integer("days") - 1);
    const knownUntil = agentKnown(snapshot).dates.to;
    const rows = snapshot.dates.filter((row) => {
      const { first, last } = span(row);
      return (
        (kind === "all" || row.kind === kind) &&
        (withDone || !row.done) &&
        matches(filter.codes, row.module) &&
        last >= from &&
        first <= to
      );
    });
    const body = compact({
      from,
      to,
      dates: rows.map(dateRow),
      note: noteOf(
        to > knownUntil ? NEXT.datesUntil(knownUntil) : undefined,
        elsewhereNote(snapshot.profile.programme.id),
      ),
      clamped: args.clamped,
    });
    // Cut between days: from the first day left out, the next call repeats none of this one's (a window open across it, both).
    const value = fitGroups<{ date: string }>(
      personal(record, clock.now(), body),
      "dates",
      (row) => row.date,
      (day) => NEXT.rest("dates", `from=${day} days=${daysBetween(day, to) + 1}`),
    );
    return { ok: true, value };
  },
};
