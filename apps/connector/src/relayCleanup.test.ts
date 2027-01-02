/** Rule 10: the relay's crons delete at least as many spaces a day as a day can create, without stopping anyone's new devices. */
import { afterAll, beforeAll, expect, it } from "vitest";
import { BUDGETS, NEW_DEVICES_AT, OPEN, OPEN_SHARE } from "@studium-autopilot/relay/server";
import { RELAY_CRON_BUDGET } from "./relayMount";
import { miniflareWorld, type MiniflareWorld } from "./testingRelay";

/** `crons` in wrangler.toml: hourly and once daily. */
const RUNS_A_DAY = 25;
const DAY_MS = 86_400_000;

let world: MiniflareWorld;
beforeAll(async () => void (world = await miniflareWorld()), 120_000);
afterAll(() => world?.dispose?.());

it("deletes within a day every space a full day of creations left alone, each with a day's uploads", async () => {
  const long = new Date(world.now() - 9 * DAY_MS).toISOString().slice(0, 10);
  for (const [spaceClass, count] of [
    ["open", OPEN.perDay],
    ["attested", BUDGETS.creations],
  ] as const) {
    const ids = `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)`;
    await world.rows(
      `${ids} INSERT INTO relay_space (id, class, created_day, lone_day, lone_at, devices, files) SELECT ?2 || i, ?2, ?3, ?3, ?4, 1, ?5 FROM n`,
      count,
      spaceClass,
      long,
      world.now() - 9 * DAY_MS,
      OPEN.spacePuts,
    );
    await world.rows(
      `${ids} INSERT INTO relay_device (space, slot, token_hash, seen_day) SELECT ?2 || i, 'a', 'h', ?3 FROM n`,
      count,
      spaceClass,
      long,
    );
    await world.rows(
      `${ids}, f(j) AS (SELECT 1 UNION ALL SELECT j + 1 FROM f WHERE j < ?3)
       INSERT INTO relay_file (space, path, version, size, name, booked) SELECT ?2 || i, 'p' || j, 1, 0, 'x', 0 FROM n, f`,
      count,
      spaceClass,
      OPEN.spacePuts,
    );
  }
  await world.rows("UPDATE relay_totals SET open_spaces = ?1 WHERE id = 1", OPEN.perDay);

  let deleted = 0;
  for (let run = 0; run < RUNS_A_DAY; run++) {
    const { janitor } = await world.cron(run === 0, RELAY_CRON_BUDGET);
    expect(janitor.usage.statements).toBeLessThanOrEqual(RELAY_CRON_BUDGET.statements);
    expect(janitor.usage.rowsWritten).toBeLessThanOrEqual(RELAY_CRON_BUDGET.rowsWritten);
    deleted += janitor.lone;
  }
  expect(deleted).toBe(OPEN.perDay + BUDGETS.creations);
  for (const table of ["relay_space", "relay_device", "relay_file"])
    expect(await world.rows(`SELECT count(*) AS n FROM ${table}`), table).toEqual([{ n: 0 }]);
}, 120_000);

it("a day of nothing but deletions beside the open spaces' share stays below where new devices stop", () => {
  const rows = RUNS_A_DAY * RELAY_CRON_BUDGET.rowsWritten + BUDGETS.rowsWritten * OPEN_SHARE;
  expect(rows).toBeLessThan(BUDGETS.rowsWritten * NEW_DEVICES_AT);
});
