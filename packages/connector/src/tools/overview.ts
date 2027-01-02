/**
 * `overview`: the student's next days in one call, as Heute and Woche show them. Each day has its lessons (changes marked), what
 * is due that day (deadlines, exams, registration windows closing) and events starting that day; then today's study plan,
 * flashcards, new documents, to-dos due and the next exams. Those lists are short by construction; only a long stretch of days is
 * cut, at whole days. Parts the upload left out are named in `note`, so an agent doesn't take them for "none".
 */
import { addDays, berlinToday, daysBetween, type AgentDate } from "@studium-autopilot/core";
import { clock, weekdayOf } from "../format";
import { elsewhereNote } from "../notes";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { moduleNames } from "./modules";
import { fitList } from "./result";
import { A, B, compact, dateTitle, dueDay, lessonRow, noteOf, O, output, personal, S } from "./rows";
import { pickRow } from "./studyPlan";
import type { ToolDefinition } from "./types";

const TODOS = 10;
const EXAMS = 3;
const LATEST_FILES = 5;

const dueRow = (row: AgentDate) =>
  compact({
    kind: row.kind,
    title: dateTitle(row),
    time:
      row.kind === "registration"
        ? row.registration?.closesAt === undefined
          ? undefined
          : clock(row.registration.closesAt)
        : row.start === undefined
          ? undefined
          : clock(row.start),
    module: row.module,
    estimated: row.estimated,
    unofficial: row.unofficial,
    interim_test: row.exam?.interimTest,
  });

export const overview: ToolDefinition = {
  name: "overview",
  ...TOOL_TEXT.overview,
  personal: true,
  alwaysLoad: true,
  params: { days: { kind: "integer", min: 1, max: 21, fallback: 7, description: FIELD_TEXT.overviewDays } },
  outputSchema: output(
    {
      as_of: O,
      today: S,
      days: A,
      study_today: O,
      cards_due: O,
      new_documents: O,
      todos_due: A,
      exams_next: A,
      note: S,
      clamped: B,
      truncated: B,
      next: S,
    },
    ["as_of", "today", "days"],
  ),
  run(args, { record, clock: now }) {
    const snapshot = record.snapshot;
    const today = berlinToday(now);
    const count = args.integer("days");
    const last = addDays(today, count - 1);
    const names = moduleNames(snapshot);
    const open = snapshot.dates.filter((row) => !row.done);
    const days = Array.from({ length: count }, (_, i) => {
      const date = addDays(today, i);
      const lessons = snapshot.lessons
        .filter((lesson) => lesson.date === date)
        .map((lesson) => {
          const {
            date: _date,
            weekday: _weekday,
            module_name: _name,
            source: _source,
            link: _link,
            ...rest
          } = lessonRow(lesson, names);
          return rest.status === "normal" ? (({ status: _status, ...plain }) => plain)(rest) : rest;
        });
      const due = open
        .filter(
          (row) =>
            (row.kind === "registration" ? !row.registration?.registered : row.kind !== "event") &&
            dueDay(row) === date,
        )
        .map(dueRow);
      const events = open
        .filter((row) => row.kind === "event" && row.date === date)
        .map((row) =>
          compact({
            title: dateTitle(row),
            time: row.start === undefined ? undefined : clock(row.start),
            place: row.place,
            estimated: row.estimated,
            unofficial: row.unofficial,
          }),
        );
      return compact({ date, weekday: weekdayOf(date), lessons, due, events });
    });
    const plan = snapshot.plan;
    const files = [...(snapshot.documents?.files ?? [])].sort((a, b) =>
      a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
    );
    const documents = snapshot.documents;
    const todos = snapshot.todos
      .filter((todo) => !todo.done && todo.due !== undefined && todo.due <= last)
      .sort((a, b) => ((a.due ?? "") < (b.due ?? "") ? -1 : 1))
      .slice(0, TODOS)
      .map((todo) =>
        compact({ text: todo.text, module: todo.module, due: todo.due, overdue: (todo.due ?? today) < today }),
      );
    const exams = open
      .filter((row) => row.kind === "exam" && row.date >= today)
      .slice(0, EXAMS)
      .map((row) =>
        compact({
          title: dateTitle(row),
          date: row.date,
          start: row.start === undefined ? undefined : clock(row.start),
          module: row.module,
          estimated: row.estimated,
          unofficial: row.unofficial,
          interim_test: row.exam?.interimTest,
        }),
      );
    const value = personal(
      record,
      now.now(),
      compact({
        today,
        days,
        study_today: plan
          ? { date: plan.today.date, minutes: plan.today.minutes, picks: plan.today.picks.map(pickRow) }
          : undefined,
        cards_due: snapshot.cards?.due,
        new_documents: documents
          ? {
              count: documents.files.length + documents.items.length + documents.coursePages.length,
              latest: files
                .slice(0, LATEST_FILES)
                .map((file) => compact({ title: file.title, module: file.module, kind: file.kind, date: file.date })),
            }
          : undefined,
        todos_due: todos,
        exams_next: exams,
        note: noteOf(
          snapshot.omitted?.length ? NEXT.omitted(snapshot.omitted) : undefined,
          elsewhereNote(snapshot.profile.programme.id),
        ),
        clamped: args.clamped,
      }),
    );
    // Lists other than the days are short by construction; a long stretch of days is cut at whole days.
    return {
      ok: true,
      value: fitList<{ date: string }>(value, "days", (left) =>
        NEXT.overviewRest(left.date, daysBetween(left.date, last) + 1),
      ),
    };
  },
};
