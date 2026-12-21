/** `todos`: the student's to-dos, overdue first, then by due date, undated after them; done ones on request. */
import { berlinToday, type AgentTodo } from "@studium-autopilot/core";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, resolveModules } from "./modules";
import { fitList } from "./result";
import { A, B, compact, O, output, personal, S } from "./rows";
import type { ToolDefinition } from "./types";

const rank = (todo: AgentTodo) => `${todo.done ? 1 : 0}|${todo.due ?? "9999-99-99"}`;

export const todos: ToolDefinition = {
  name: "todos",
  ...TOOL_TEXT.todos,
  personal: true,
  params: {
    module: { kind: "module", description: FIELD_TEXT.module },
    include_done: { kind: "boolean", description: FIELD_TEXT.includeDone },
  },
  outputSchema: output({ as_of: O, todos: A, truncated: B, next: S }, ["as_of", "todos"]),
  run(args, { record, clock }) {
    const snapshot = record.snapshot;
    const filter = resolveModules(args.modules("module"), snapshot);
    if (!filter.ok) return filter;
    const today = berlinToday(clock);
    const withDone = args.flag("include_done");
    const rows = snapshot.todos
      .filter((todo) => (withDone || !todo.done) && matches(filter.codes, todo.module))
      .sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))
      .map((todo) =>
        compact({
          text: todo.text,
          module: todo.module,
          due: todo.due,
          overdue: !todo.done && todo.due !== undefined && todo.due < today,
          done: todo.done,
        }),
      );
    return {
      ok: true,
      value: fitList(personal(record, clock.now(), { todos: rows }), "todos", () => NEXT.narrow("todos")),
    };
  },
};
