/** sql.js (MIT), the asm.js build: SQLite compiled to JavaScript, used only by the web harness (`data/webDb.ts`). */
declare module "sql.js/dist/sql-asm.js" {
  interface Statement {
    bind(values: unknown[]): void;
    step(): boolean;
    getAsObject(): Record<string, unknown>;
    free(): void;
  }
  interface Database {
    exec(sql: string): unknown;
    prepare(sql: string): Statement;
    getRowsModified(): number;
    close(): void;
  }
  const initSqlJs: () => Promise<{ Database: new () => Database }>;
  export default initSqlJs;
}
