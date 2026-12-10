/**
 * The fake relay's database (`sqlDb.ts`): sql.js (MIT), its single-file build with the WebAssembly inline; and the Worker's
 * migrations, read as text through Vite's `?raw` suffix, so the fake needs no file system.
 */
declare module "*.sql?raw" {
  const text: string;
  export default text;
}

declare module "sql.js/dist/sql-wasm-inline.js" {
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
