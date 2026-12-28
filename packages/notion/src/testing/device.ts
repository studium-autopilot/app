/** A device for the sync's tests: what its app holds, what it knows of Notion, and a sync of the two. */
import type { IsoDate } from "@studium-autopilot/core";
import type { Incoming } from "../incoming";
import type { EntryRow, NotionWords, StudyRows, TaskRow } from "../model";
import { EMPTY_STATE, type NotionState } from "../state";
import { syncNotion, type SyncEnd } from "../sync";
import { createFakeNotion, plainText, type FakeNotion, type FakePage } from "./fakeNotion";

export const day = (text: string) => text as IsoDate;
const kind = (name: string) => ({ name, color: "blue" });
export const WORDS: NotionWords = {
  page: { title: "Study", icon: "🎓", intro: "Kept up to date." },
  sources: {
    entries: { title: "Calendar", icon: "📅" },
    tasks: { title: "Tasks", icon: "✅" },
    modules: { title: "Modules", icon: "📚" },
  },
  props: {
    entries: {
      title: "Name",
      when: "Date",
      kind: "Kind",
      module: "Module",
      place: "Place",
      hint: "Hint",
      done: "Done",
      link: "Link",
      key: "Key",
    },
    tasks: { title: "Task", done: "Done", when: "Due", module: "Module", key: "Key" },
    modules: { title: "Name", code: "Code", semester: "Semester", ects: "ECTS", status: "Status", key: "Key" },
  },
  backlinks: { entries: "Dates", tasks: "Tasks" },
  kinds: {
    lecture: kind("Lecture"),
    exercise: kind("Exercise"),
    tutorial: kind("Tutorial"),
    seminar: kind("Seminar"),
    course: kind("Course"),
    exam: kind("Exam"),
    deadline: kind("Deadline"),
    registration: kind("Registration"),
    event: kind("Event"),
  },
  views: {
    month: "Month",
    week: "Week",
    upcoming: "Next",
    all: "All",
    open: "Open",
    allTasks: "All",
    modules: "Modules",
  },
  removed: "No longer in the app",
  keyNote: "Links this row to the app",
};

export const lecture = (date: string, patch: Partial<EntryRow> = {}): EntryRow => ({
  id: `series|${date}|615`,
  title: "Lecture",
  when: { date: day(date), start: 615, end: 705 },
  kind: "lecture",
  module: "M1",
  place: "Room 1",
  done: false,
  tickable: false,
  ...patch,
});
export const deadline = (patch: Partial<EntryRow> = {}): EntryRow => ({
  id: "own:sheet",
  title: "Sheet 3",
  when: { date: day("2026-11-20") },
  kind: "deadline",
  done: false,
  tickable: true,
  ...patch,
});
export const task = (id: string, patch: Partial<TaskRow> = {}): TaskRow => ({
  id,
  title: `Task ${id}`,
  done: false,
  ...patch,
});

/** A device: what its app holds, what it knows of Notion, and a sync with it. */
export function device(notion: FakeNotion, rows: Partial<StudyRows> = {}) {
  const app: StudyRows = {
    today: day("2026-11-11"),
    entries: [lecture("2026-11-04"), lecture("2026-11-12"), deadline()],
    tasks: [task("a", { module: "M1" })],
    modules: [{ code: "M1", name: "Maths", ects: 9, status: "Active", semester: "WiSe 2026/27" }],
    ...rows,
  };
  const self = {
    app,
    state: EMPTY_STATE,
    changes: [] as Incoming[],
    refused: [] as (string | null)[],
    slept: 0,
    async sync(deadlineMs = Infinity): Promise<SyncEnd> {
      let clock = 0;
      const end = await syncNotion(
        {
          http: notion.http,
          words: WORDS,
          sleep: async (ms) => void ((self.slept += ms), (clock += ms)),
          now: () => clock++,
          deadline: deadlineMs,
          live: () => undefined,
          rows: () => self.app,
          refused: (code) => self.refused.push(code),
          progress: () => undefined,
          keep: async (state) => void (self.state = JSON.parse(JSON.stringify(state)) as NotionState),
          apply: async (changes) => {
            self.changes.push(...changes);
            for (const change of changes) apply(change);
          },
        },
        self.state,
      );
      return end;
    },
    set(patch: Partial<StudyRows>) {
      self.app = { ...self.app, ...patch };
    },
  };
  const apply = (change: Incoming) => {
    const { tasks, entries } = self.app;
    if (change.kind === "tick")
      self.set({ entries: entries.map((row) => (row.id === change.id ? { ...row, done: change.done } : row)) });
    else if (change.kind === "task-add") self.set({ tasks: [...tasks, change.task] });
    else if (change.kind === "task-delete") self.set({ tasks: tasks.filter((row) => row.id !== change.id) });
    else self.set({ tasks: tasks.map((row) => (row.id === change.task.id ? change.task : row)) });
  };
  return self;
}
export const writes = (notion: FakeNotion) =>
  notion.requests.filter((r) => /^(?:PATCH|POST (?:pages|databases|views))/.test(r)).length;
export const title = (text: string) => ({ title: [{ type: "text", text: { content: text } }] });
export const textOf = (page: FakePage, name: string) => plainText(page.properties[name]);
export async function synced(rows?: Partial<StudyRows>) {
  const notion = createFakeNotion();
  const phone = device(notion, rows);
  const end = await phone.sync();
  if (end.kind !== "done") throw new Error(`the first sync stopped: ${end.reason}`);
  return { notion, phone };
}
