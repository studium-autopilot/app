/**
 * Test support, imported only by tests: the matrix's cases that hold only once a unit of the cross-platform design has landed
 * (`Android sync design 2026-12-04.md` §4). Such a case runs as an expected failure (`it.fails`) that names its units, and it must
 * fail for that reason: every assertion that waits for a unit carries `until(units)` in its message, and a case that fails on
 * anything else fails the run, saying what it failed on. A unit that lands adds itself to `LANDED`; its cases then run as plain
 * tests, and one that still fails shows where the unit falls short. `MATRIX_LANDED=U-carry,U-open npx vitest run …` runs a
 * unit's cases as plain tests without landing it, to see each fail and why (a reviewer's "fails on main").
 */
import { it } from "vitest";

export type Unit = "U-carry" | "U-gate" | "U-open" | "U-akey" | "U-verify" | "U-selfcheck" | "U-trim" | "U-restore" | "U-words" | "U-backends";

/** The units landed on this branch: a unit that lands adds itself here. */
const LANDED_HERE: readonly Unit[] = ["U-carry", "U-gate", "U-open", "U-backends"];

/** Those, and the ones `MATRIX_LANDED` names for one run. */
export const LANDED: ReadonlySet<Unit> = new Set([...LANDED_HERE, ...((process.env.MATRIX_LANDED ?? "").split(",").filter(Boolean) as Unit[])]);

/** The tag an assertion that waits for `units` carries in its message. */
export const until = (units: readonly Unit[]): string => `[until ${units.join(" + ")}]`;

/** An assertion message: what is checked, tagged with the units it waits for (none: it holds today). */
export const because = (units: readonly Unit[], what: string): string => (units.length > 0 ? `${until(units)} ${what}` : what);

const waits = (units: readonly Unit[]) => units.some((unit) => !LANDED.has(unit));

/** The case's name as the run lists it: with the units it waits for, while it does. */
export const named = (units: readonly Unit[], name: string): string => (waits(units) ? `${name} ${until(units)}` : name);

/**
 * A case of the matrix: a plain test when it holds today (`units` empty) or every unit it waits for landed, else an expected
 * failure that must fail on an assertion tagged with `until(units)`.
 */
export function target(units: readonly Unit[], name: string, body: () => Promise<void> | void, timeout?: number): void {
  if (!waits(units)) {
    it(name, body, timeout);
    return;
  }
  const tag = until(units);
  it.fails(
    named(units, name),
    async () => {
      try {
        await body();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes(tag)) throw error;
        // Another failure than the one stated: the expected failure passes, so `it.fails` fails the run.
        console.error(`"${name}" failed, but not on an assertion tagged ${tag}:`, error);
      }
    },
    timeout,
  );
}
