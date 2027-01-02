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
  key: string;
}

/** A department's general exam registration with both its days; null for every other event. */
function entryOf(event: StudyEvent, departments: ReadonlyMap<string, string | null>): Entry | null {
  const { registration } = event;
  if (event.source !== "central" || event.category !== "deadline" || event.cancelled) return null;
  if (registration?.kind !== "exam" || !registration.from || !registration.until) return null;
  if (event.moduleCode !== undefined || event.groupId === undefined) return null;
  const department = departments.get(event.groupId);
  const [, name, semester] = TITLE.exec(event.title) ?? [];
  if (!department || !name || !semester) return null;
  const central = department === CENTRAL_DEPARTMENT;
  if (central ? name !== MAIN_SITTING : /termin/i.test(name)) return null;
  const { from, fromMinute, until, untilMinute } = registration;
  const key = [
    ...[semester, from, fromMinute, until, untilMinute, event.start, event.startMinute, event.end, event.endMinute],
    ...[event.place, event.resit, event.estimated, event.unofficial, isMandatory(event)],
  ];
  return {
    event,
    department,
    subject: central ? "Wirtschaftswissenschaft" : name,
    key: JSON.stringify(key.map((value) => value ?? null)),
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

/** The entries of `events` by window, hidden ones and lone ones too. */
function windowsOf(events: readonly StudyEvent[], departments: ReadonlyMap<string, string | null>): Entry[][] {
  const windows = new Map<string, Entry[]>();
  for (const event of events) {
    const entry = entryOf(event, departments);
    if (entry) windows.set(entry.key, [...(windows.get(entry.key) ?? []), entry]);
  }
  return [...windows.values()];
}

/**
 * A window's subjects in their order, without what the student hid. A department with two such windows on the same days has
 * none, as nobody can say which of them the other subject's is.
 */
function subjectsOf(window: readonly Entry[], states: readonly EventState[]): Entry[] {
  const shown = window.filter((entry) => !eventStateOf(states, entry.event.id)?.hidden);
  return shown
    .filter((entry) => shown.filter((other) => other.department === entry.department).length === 1)
    .sort((a, b) => compareText(a.subject, b.subject));
}

/**
 * `events` with the exam registrations several departments share as one event each, in the place and under the id of its first
 * subject; the same array where none is shared. `departments`: each group's (`groupDepartmentsOf`). Ticked and open subjects
 * stay apart: Geschichte ticked off says nothing about an open Politikwissenschaft, which must ring on.
 */
export function withSharedWindows(
  events: readonly StudyEvent[],
  states: readonly EventState[],
  departments: ReadonlyMap<string, string | null>,
): readonly StudyEvent[] {
  const shared = new Map<string, StudyEvent | null>();
  for (const window of windowsOf(events, departments)) {
    const subjects = subjectsOf(window, states);
    const ticked = (entry: Entry) => eventStateOf(states, entry.event.id)?.done === true;
    for (const entries of [subjects.filter(ticked), subjects.filter((entry) => !ticked(entry))]) {
      const [first] = entries;
      if (!first || entries.length < 2) continue;
      for (const { event } of entries) shared.set(event.id, null);
      shared.set(first.event.id, joined(entries, first));
    }
  }
  if (!shared.size) return events;
  return events.flatMap((event) => {
    const one = shared.get(event.id);
    return one === undefined ? [event] : one ? [one] : [];
  });
}

/**
 * The date the page of `id` shows, from the lists' `events`: a shared window with all its subjects, ticked or not, so the page
 * stays as it is while the student ticks one after the other, whichever subject's row or reminder opened it. Without the
 * subjects they hid; the last one left is a date like any other.
 */
export function pageEvent(
  id: string,
  events: readonly StudyEvent[],
  states: readonly EventState[],
  departments: ReadonlyMap<string, string | null>,
): StudyEvent | undefined {
  const entries = events.flatMap((event) => event.sharedBy?.map((entry) => entry.event) ?? [event]);
  const own = entries.find((event) => event.id === id);
  const window = windowsOf(entries, departments).find((all) => all.some(({ event }) => event.id === id));
  if (!own || !window) return own;
  const subjects = subjectsOf(window, states);
  const [first] = subjects;
  if (!first || (!eventStateOf(states, id)?.hidden && !subjects.some(({ event }) => event.id === id))) return own;
  return subjects.length > 1 ? joined(subjects, first) : first.event;
}
