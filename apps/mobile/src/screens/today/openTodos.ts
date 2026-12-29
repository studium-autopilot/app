/** Heute's to-dos in their order. */
import { compareText, type Todo } from "@studium-autopilot/core";

const dueOf = (todo: Pick<Todo, "due">): string => todo.due ?? "9999";

/** The earlier due day first. Two of one day (or none) say so with 0: without it Hermes and V8 would each put them in an order of their own. */
export const byDue = (a: Pick<Todo, "due">, b: Pick<Todo, "due">): number => compareText(dueOf(a), dueOf(b));

/** The open ones by due day, within one in the list's order. */
export const openTodos = (todos: readonly Todo[]): Todo[] => todos.filter((todo) => !todo.done).sort(byDue);
