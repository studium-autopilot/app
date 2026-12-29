/**
 * The exam registration of a student with two subjects: the central data has one entry per department, and most departments
 * follow the examinations office's general days, so Geschichte with Politikwissenschaft saw one window twice and every reminder
 * rang twice. Such entries become one event here, before anything lists or rings them, so Termine, Heute, Prüfungen, the
 * reminders, the widgets and the assistant's dates can't disagree. In doubt they stay apart: a window hidden under another
 * costs a semester, a second row costs a glance.
 */
import {
  AGENT_INFO_CHARS,
  CENTRAL_DEPARTMENT,
  compareText,
  eventStateOf,
  isMandatory,
  truncate,
  type EventState,
  type StudyEvent,
} from "@studium-autopilot/core";

/** "Prüfungsanmeldung Geschichte WS 2026/27": a title that says more names a window of its own kind. */
const TITLE = /^Prüfungsanmeldung (.+) ((?:WS|SS) \d{4}(?:\/\d{2})?)$/;
/** The central department's window names its sitting, not its subject. */
const MAIN_SITTING = "Haupttermin";

interface Entry {
  event: StudyEvent;
  department: string;
  subject: string;
  /** What must agree for two entries to be one window. */
  window: string;
}

/**
 * A department's general exam registration with both its days, which the student hasn't hidden; null for every other event. The
 * tick is part of the window: Geschichte ticked off says nothing about an open Politikwissenschaft, which must ring on.
 */
function entryOf(
  event: StudyEvent,
  states: readonly EventState[],
  departments: ReadonlyMap<string, string | null>,
): Entry | null {
  const { registration } = event;
  if (event.source !== "central" || event.category !== "deadline" || event.cancelled) return null;
  if (registration?.kind !== "exam" || !registration.from || !registration.until) return null;
  if (event.moduleCode !== undefined || event.groupId === undefined) return null;
  const department = departments.get(event.groupId);
  const [, name, semester] = TITLE.exec(event.title) ?? [];
  if (!department || !name || !semester) return null;
  const central = department === CENTRAL_DEPARTMENT;
  if (central ? name !== MAIN_SITTING : /termin/i.test(name)) return null;
  const state = eventStateOf(states, event.id);
  if (state?.hidden) return null;
  const { from, fromMinute, until, untilMinute } = registration;
  const window = [
    ...[semester, from, fromMinute, until, untilMinute, event.start, event.startMinute, event.end, event.endMinute],
    ...[event.place, event.resit, event.estimated, event.unofficial, isMandatory(event), state?.done === true],
  ];
  return {
    event,
    department,
    subject: central ? "Wirtschaftswissenschaft" : name,
    window: JSON.stringify(window.map((value) => value ?? null)),
  };
}

/** "Geschichte und Sport"; only commas where a subject has an "und" of its own ("Anglistik und Amerikanistik, Geschichte"). */
function listed(subjects: readonly string[]): string {
  if (subjects.some((subject) => subject.includes(" und "))) return subjects.join(", ");
  return `${subjects.slice(0, -1).join(", ")} und ${subjects.at(-1)}`;
}

function joined(entries: readonly Entry[], first: Entry): StudyEvent {
  const subjects = entries.map((entry) => entry.subject);
  // For the student's assistant, whose row has one text and one link: what each subject says, with its page where that is another.
  const info = entries
    .flatMap(({ subject, event }) => {
      const page = event.sourceUrl === first.event.sourceUrl ? undefined : event.sourceUrl;
      const said = [event.info && truncate(event.info, AGENT_INFO_CHARS), page].filter(Boolean).join(" ");
      return said ? [`${subject}: ${said}`] : [];
    })
    .join("\n");
  const { info: _own, ...event } = first.event;
  return {
    ...event,
    title: event.title.replace(TITLE, (_title, _name, semester: string) => {
      return `Prüfungsanmeldung ${listed(subjects)} ${semester}`;
    }),
    ...(info ? { info } : {}),
    sharedBy: entries.map(({ subject, event }) => ({ subject, event })),
  };
}

/**
 * `events` with the exam registrations several departments share as one event each, in the place and under the id of its first
 * subject; the same array where none is shared. `departments`: each group's (`groupDepartmentsOf`). A department with two such
 * windows on the same days keeps both rows, as nobody can say which of them the other subject's is.
 */
export function withSharedWindows(
  events: readonly StudyEvent[],
  states: readonly EventState[],
  departments: ReadonlyMap<string, string | null>,
): readonly StudyEvent[] {
  const windows = new Map<string, Entry[]>();
  for (const event of events) {
    const entry = entryOf(event, states, departments);
    if (entry) windows.set(entry.window, [...(windows.get(entry.window) ?? []), entry]);
  }
  const shared = new Map<string, StudyEvent | null>();
  for (const all of windows.values()) {
    const entries = all
      .filter((entry) => all.filter((other) => other.department === entry.department).length === 1)
      .sort((a, b) => compareText(a.subject, b.subject));
    const [first] = entries;
    if (!first || entries.length < 2) continue;
    for (const { event } of entries) shared.set(event.id, null);
    shared.set(first.event.id, joined(entries, first));
  }
  if (!shared.size) return events;
  return events.flatMap((event) => {
    const one = shared.get(event.id);
    return one === undefined ? [event] : one ? [one] : [];
  });
}

/** The ids a date stands for: every entry's of a shared window, else its own. */
export const entryIds = (event: StudyEvent): string[] => event.sharedBy?.map((entry) => entry.event.id) ?? [event.id];
