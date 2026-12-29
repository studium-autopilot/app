/**
 * A `RelayDb` that counts what passes through it: statements, and the rows D1 says they read and wrote (`meta`). The janitor and
 * the sweep stop on it at their budget; tests read the rows a route costs from it. A batch hands D1 its own statements. `counted`
 * is called after each answer, its rows already in `usage`.
 */
import type { RelayDb, RelayMeta, RelayStatement } from "./storage";

export interface Usage {
  statements: number;
  rowsRead: number;
  rowsWritten: number;
}

export interface Metered {
  db: RelayDb;
  usage: Usage;
}

export function metered(inner: RelayDb, counted: () => void = () => undefined): Metered {
  const usage: Usage = { statements: 0, rowsRead: 0, rowsWritten: 0 };
  const originals = new WeakMap<RelayStatement, RelayStatement>();
  const add = (...metas: (RelayMeta | undefined)[]) => {
    for (const meta of metas) {
      usage.rowsRead += meta?.rows_read ?? 0;
      usage.rowsWritten += meta?.rows_written ?? 0;
    }
    counted();
  };
  const wrap = (statement: RelayStatement): RelayStatement => {
    const wrapper: RelayStatement = {
      bind: (...values) => wrap(statement.bind(...values)),
      async all<T>() {
        usage.statements++;
        const answer = await statement.all<T>();
        add(answer.meta);
        return answer;
      },
      async run() {
        usage.statements++;
        const answer = await statement.run();
        add(answer.meta);
        return answer;
      },
    };
    originals.set(wrapper, statement);
    return wrapper;
  };
  const db: RelayDb = {
    prepare: (sql) => wrap(inner.prepare(sql)),
    async batch(statements) {
      usage.statements += statements.length;
      const answers = await inner.batch(statements.map((statement) => originals.get(statement) ?? statement));
      add(...answers.map((answer) => answer.meta));
      return answers;
    },
  };
  return { db, usage };
}
