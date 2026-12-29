/** What the student did in Notion, as their own change in the app: one transaction for the to-dos, and each date's tick. */
import type { Todo } from "@studium-autopilot/core";
import type { Incoming } from "@studium-autopilot/notion";
import { deleteTodo, loadUserState, putTodo } from "../../data/userRepo";
import { writeRows } from "../rowWrite";
import type { Runtime } from "../runtime";
import { setEventState } from "../studyActions";
import { moduleLabels, type ModuleLabels } from "./modules";
import { eventIdOf } from "./rows";

type TaskChange = Exclude<Incoming, { kind: "tick" }>;

function todoOf({ task }: Extract<TaskChange, { kind: "task-add" | "task-change" }>, labels: ModuleLabels): Todo {
  const moduleCode = labels.codeOf(task.module);
  return {
    id: task.id,
    text: task.title,
    ...(moduleCode !== undefined ? { moduleCode } : {}),
    ...(task.due !== undefined ? { due: task.due } : {}),
    done: task.done,
  };
}

export async function applyIncoming(rt: Runtime, changes: readonly Incoming[]): Promise<void> {
  const tasks = changes.filter((change): change is TaskChange => change.kind !== "tick");
  if (tasks.length) {
    const labels = moduleLabels(rt.catalog);
    const todos = await writeRows(rt, async (tx, at) => {
      let stored = [...(await loadUserState(tx)).todos];
      for (const change of tasks) {
        if (change.kind === "task-delete") {
          await deleteTodo(tx, change.id, at);
          stored = stored.filter((todo) => todo.id !== change.id);
          continue;
        }
        const index = stored.findIndex((todo) => todo.id === change.task.id);
        // Deleted in the app while the sync ran: it stays so.
        if (index < 0 && change.kind === "task-change") continue;
        const todo = todoOf(change, labels);
        await putTodo(tx, todo, index < 0 ? stored.length : index, at);
        if (index < 0) stored.push(todo);
        else stored[index] = todo;
      }
      return stored;
    });
    rt.user = { ...rt.user, todos };
  }
  for (const change of changes)
    if (change.kind === "tick") await setEventState(rt, eventIdOf(change.id), { done: change.done });
}
