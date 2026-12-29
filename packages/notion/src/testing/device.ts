/** A device for the sync's tests: what its app holds, what it knows of Notion, and a sync of the two. */
import type { IsoDate } from "@studium-autopilot/core";
import type { Incoming, TaskChange } from "../incoming";
import type { EntryRow, FileRow, NotionWords, SourceName, StudyRows, TaskRow } from "../model";
import { EMPTY_STATE, type NotionState } from "../state";
import { syncNotion, type SyncEnd } from "../sync";
import { createFakeNotion, plainText, type FakeNotion, type FakePage } from "./fakeNotion";

export const day = (text: string) => text as IsoDate;
const kind = (name: string) => ({ name, color: "blue" });
export const WORDS: NotionWords = {
  sources: {
    entries: { title: "Calendar", icon: "📅" },
    tasks: { title: "Tasks", icon: "✅" },
    files: { title: "Documents", icon: "📄" },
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
    files: {
      title: "Name",
      module: "Module",
      folder: "Folder",
      file: "File",
      changed: "Changed",
      hint: "Hint",
      link: "ILIAS",
      key: "Key",
    },
  },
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
    byModule: "By module",
    newest: "Newest",
  },
  removed: "No longer in the app",
  tooLarge: "Only in ILIAS: too large",
  notTaken: "Only in ILIAS: kind of file",
  notHere: "Only in ILIAS: not in the app",
  refused: "Only in ILIAS: refused",
  notes: {
    entries: {
      when: "App: date",
      kind: "App: kind",
      module: "App: module",
      place: "App: place",
      hint: "App: hint",
      done: "App: done",
      link: "App: link",
      key: "Links this date to the app",
    },
    tasks: { done: "App: done", when: "App: due", module: "App: module", key: "Links this task to the app" },
    files: {
      module: "App: module",
      folder: "App: folder",
      file: "App: file",
      changed: "App: changed",
      hint: "App: hint",
      link: "App: link",
      key: "Links this document to the app",
    },
  },
  settingUp: " (setting up)",
};

export const lecture = (date: string, patch: Partial<EntryRow> = {}): EntryRow => ({
  id: `series|${date}|615`,
  title: "Lecture",
  when: { date: day(date), start: 615, end: 705 },
  kind: "lecture",
  module: "M1 Maths",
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

export const file = (id: string, patch: Partial<FileRow> = {}): FileRow => ({
  id,
  title: `Slides ${id}`,
  module: "M1 Maths",
  folder: "Lecture",
  link: "https://ilias.example.org/1",
  changed: day("2026-11-02"),
  version: "v1",
  name: `Slides ${id}.pdf`,
  size: 1000,
  ...patch,
});

/** A device: what its app holds, what it knows of Notion, and a sync with it. */
export function device(notion: FakeNotion, rows: Partial<StudyRows> = {}, files: readonly FileRow[] = []) {
  const app: StudyRows = {
    today: day("2026-11-11"),
    complete: true,
    entries: [lecture("2026-11-04"), lecture("2026-11-12"), deadline()],
    tasks: [task("a", { module: "M1 Maths" })],
    modules: ["M1 Maths", "M2 Law, Part 1"],
    ...rows,
  };
  const self = {
    app,
    files,
    parts: ["tasks", "entries", "files"] as SourceName[],
    state: EMPTY_STATE,
    changes: [] as Incoming[],
    refused: [] as (string | null)[],
    slept: 0,
    /** Something the student does in the app right before the sync's changes land there. */
    beforeApply: (): void => undefined,
    async content(id: string): Promise<Uint8Array> {
      const { version, size } = self.files.find((one) => one.id === id) as FileRow;
      const bytes = new Uint8Array(size);
      bytes.set(new TextEncoder().encode(`${id} ${version}`));
      return bytes;
    },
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
          parts: self.parts,
          rows: () => self.app,
          files: async () => self.files,
          content: (id) => self.content(id),
          gone: async (name, state) => {
            self.parts = self.parts.filter((part) => part !== name);
            self.state = state;
          },
          refused: (code) => self.refused.push(code),
          progress: () => undefined,
          keep: async (state) => {
            // What was stored stays as it was, however the sync goes on.
            for (const rows of [state.tasks, state.entries, state.files]) Object.freeze(rows);
            self.state = JSON.parse(JSON.stringify(state)) as NotionState;
          },
          apply: async (changes) => {
            self.beforeApply();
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
    else self.set({ tasks: tasks.map((row) => (row.id === change.id ? patched(row, change.change) : row)) });
  };
  return self;
}
function patched({ due: hadDue, module: hadModule, ...row }: TaskRow, change: TaskChange): TaskRow {
  const due = change.due === undefined ? hadDue : change.due;
  const module = change.module === undefined ? hadModule : change.module;
  return {
    ...row,
    ...(change.title === undefined ? {} : { title: change.title }),
    ...(change.done === undefined ? {} : { done: change.done }),
    ...(due == null ? {} : { due }),
    ...(module == null ? {} : { module }),
  };
}
export const writes = (notion: FakeNotion) =>
  notion.requests.filter((r) => /^(?:PATCH|POST (?:pages|databases|views|file_uploads))/.test(r)).length;
export const title = (text: string) => ({ title: [{ type: "text", text: { content: text } }] });
export const textOf = (page: FakePage, name: string) => plainText(page.properties[name]);
export const said = (one: { bytes: Uint8Array | null } | undefined) =>
  one?.bytes ? new TextDecoder().decode(one.bytes).replace(/\0+$/, "") : undefined;
export async function synced(rows?: Partial<StudyRows>, files?: readonly FileRow[]) {
  const notion = createFakeNotion();
  const phone = device(notion, rows, files);
  const end = await phone.sync();
  if (end.kind !== "done") throw new Error(`the first sync stopped: ${end.reason}`);
  return { notion, phone };
}
