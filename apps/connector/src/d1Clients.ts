/**
 * Registered clients on D1 (`clients`, their caps on the one-row `totals`; docs/connector.md › Limits › Registrations): a
 * registration goes in only while fewer than the cap and the day's cap registered, and the count is taken afresh after each sweep.
 */
import type { ConnectorStore, RegisteredClient } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";

/** After each sweep the client count is taken afresh: 1 row written, a row read per client (at most 10,000). */
export const recountClients = (db: D1Database) =>
  db.prepare("UPDATE totals SET clients = (SELECT COUNT(*) FROM clients)");

export function d1Clients(db: D1Database): Pick<ConnectorStore, "registerClient" | "registeredClient"> {
  const one = (sql: string, ...values: unknown[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .first<Record<string, unknown>>();
  return {
    // The counts are the insert's condition and are kept beside the link count (`totals`), as `createLink` keeps that: of many
    // registrations at once only those below the caps go in, and a refused one writes nothing. Counting the clients there, not
    // with COUNT(*), keeps a registration at one row read: 10,000 a registration would spend D1 Free's 5 million reads a day.
    // The day never moves back: a registration stamped before midnight that commits after one stamped after it is checked
    // against the new day's count and leaves it as it is.
    async registerClient(client: RegisteredClient, limit) {
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO clients (id, redirect_uris, created_at) SELECT ?, ?, ? FROM totals
             WHERE clients < ? AND (CASE WHEN registration_day >= ? THEN registrations ELSE 0 END) < ?`,
          )
          .bind(client.id, JSON.stringify(client.redirectUris), client.createdAt, limit.max, limit.day, limit.perDay),
        db
          .prepare(
            `UPDATE totals SET clients = clients + 1,
               registrations = CASE WHEN registration_day = ? THEN registrations + 1 WHEN registration_day < ? THEN 1 ELSE registrations END,
               registration_day = MAX(registration_day, ?)
             WHERE EXISTS (SELECT 1 FROM clients WHERE id = ?)`,
          )
          .bind(limit.day, limit.day, limit.day, client.id),
      ]);
      if (inserted?.meta.changes === 1) return "registered";
      return ((await one("SELECT clients FROM totals"))?.clients as number) >= limit.max ? "full" : "today";
    },
    async registeredClient(id) {
      const row = await one("SELECT * FROM clients WHERE id = ?", id);
      return row
        ? {
            id: row.id as string,
            redirectUris: JSON.parse(row.redirect_uris as string) as string[],
            createdAt: row.created_at as number,
          }
        : null;
    },
  };
}
