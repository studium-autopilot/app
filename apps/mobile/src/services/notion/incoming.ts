/** What the student did in Notion, as their own change in the app: one transaction for the to-dos, and each date's tick. */
import type { Todo } from "@studium-autopilot/core";
import type { Incoming, TaskChange as Edit, TaskRow } from "@studium-autopilot/notion";
import { deleteTodo, loadUserState, putTodo } from "../../data/userRepo";
import { writeRows } from "../rowWrite";
import type { Runtime } from "../runtime";
import { setEventState } from "../studyActions";
import { moduleLabels, type ModuleLabels } from "./modules";
import { eventIdOf } from "./rows";

type TaskChange = Exclude<Incoming, { kind: "tick" }>;

function todoOf(task: TaskRow, labels: ModuleLabels): Todo {
  const moduleCode = labels.codeOf(task.module);
  return {
    id: task.id,
    text: task.title,
    ...(moduleCode !== undefined ? { moduleCode } : {}),
    ...(task.due !== undefined ? { due: task.due } : {}),
    done: task.done,
  };
}

/** The to-do as stored, with only what the student changed in Notion: a tick made here meanwhile stays. */
function edited({ moduleCode: hadModule, due: hadDue, ...todo }: Todo, change: Edit, labels: ModuleLabels): Todo {
  const moduleCode = change.module === undefined ? hadModule : labels.codeOf(change.module ?? undefined);
  const due = change.due === undefined ? hadDue : (change.due ?? undefined);
  return {
    ...todo,
    ...(change.title !== undefined ? { text: change.title } : {}),
    ...(change.done !== undefined ? { done: change.done } : {}),
    ...(moduleCode !== undefined ? { moduleCode } : {}),
    ...(due !== undefined ? { due } : {}),
  };
}

export async function applyIncoming(rt: Runtime, changes: readonly Incoming[]): Promise<void> {
  const tasks = changes.filter((change): change is TaskChange => change.kind !== "tick");
  if (tasks.length) {
    const labels = moduleLabels(rt.catalog);
    const todos = await writeRows(rt, async (tx, at) => {
      const stored = new Map((await loadUserState(tx)).todos.map((todo) => [todo.id, todo]));
      for (const change of tasks) {
        if (change.kind === "task-delete") await deleteTodo(tx, change.id, at);
        else if (change.kind === "task-add") {
          // Another device's sync may have brought it meanwhile, and a tick made there since.
          if (!stored.has(change.task.id)) await putTodo(tx, todoOf(change.task, labels), at);
        } else {
          // Deleted in the app while the sync ran: it stays so.
          const todo = stored.get(change.id);
          if (todo) await putTodo(tx, edited(todo, change.change, labels), at);
        }
      }
      return (await loadUserState(tx)).todos;
    });
    rt.user = { ...rt.user, todos };
  }
  for (const change of changes)
    if (change.kind === "tick") await setEventState(rt, eventIdOf(change.id), { done: change.done });
}
