/** Synced CRUD actions for user to-dos. */
import type { IsoDate, ModuleCode, Todo } from "@studium-autopilot/core";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import { deleteTodo as deleteTodoRow, loadUserState, putTodo } from "../data/userRepo";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

export async function addTodo(
  rt: Runtime,
  input: { text: string; moduleCode?: ModuleCode; due?: IsoDate },
): Promise<void> {
  const todo: Todo = {
    id: `todo-${randomId(rt.deps.random)}`,
    text: input.text.trim(),
    ...(input.moduleCode ? { moduleCode: input.moduleCode } : {}),
    ...(input.due ? { due: input.due } : {}),
    done: false,
  };
  await writeRows(rt, (tx, at) => putTodo(tx, todo, at));
  rt.user = { ...rt.user, todos: [...rt.user.todos.filter((t) => t.id !== todo.id), todo] };
}

/** A to-do as stored, done or not, inside the caller's transaction; null when there is none. */
export async function writeTodoDone(tx: SyncedTx, at: Stamp, id: string, done: boolean): Promise<Todo | null> {
  const todo = (await loadUserState(tx)).todos.find((t) => t.id === id);
  if (!todo) return null;
  const changed = { ...todo, done };
  await putTodo(tx, changed, at);
  return changed;
}

export const keepTodo = (rt: Runtime, next: Todo | null) => {
  if (next) rt.user = { ...rt.user, todos: rt.user.todos.map((t) => (t.id === next.id ? next : t)) };
};

export async function setTodoDone(rt: Runtime, id: string, done: boolean): Promise<void> {
  keepTodo(rt, await writeRows(rt, (tx, at) => writeTodoDone(tx, at, id, done)));
}

export async function deleteTodo(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => deleteTodoRow(tx, id, at));
  rt.user = { ...rt.user, todos: rt.user.todos.filter((t) => t.id !== id) };
}
