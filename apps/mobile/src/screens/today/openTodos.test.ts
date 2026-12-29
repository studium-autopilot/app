import { expect, it } from "vitest";
import type { Todo } from "@studium-autopilot/core";
import { byDue, openTodos } from "./openTodos";

it("orders by due day and leaves two of one day, or none, in the list's order on every engine", () => {
  const todo = (id: string, due?: string, done = false) => ({ id, text: id, done, ...(due ? { due } : {}) }) as Todo;
  const list = [todo("a"), todo("b", "2026-11-20"), todo("c"), todo("d", "2026-11-18"), todo("e", undefined, true)];
  expect(openTodos(list).map((one) => one.id)).toEqual(["d", "b", "a", "c"]);
  // An engine may ask in either order: only 0 says that they are equal.
  expect([byDue(todo("a"), todo("c")), byDue(todo("c"), todo("a"))]).toEqual([0, 0]);
});
