/**
 * The relay's own share of Cloudflare's free plan (design §3a, layer 1): 30 % of every shared daily limit, so the connector keeps
 * 70 %, and R2 by hard caps that fit beside the connector's own worst case. The Worker counts against these live (`ledger.ts`)
 * and brakes in three steps (`brakeStep`); the hourly check mails at half (`apps/connector/src/healthRules.ts`). Days are UTC
 * days, as Cloudflare counts its free limits. No imports: `apps/connector/scripts/health.mjs` runs this file with its types
 * stripped.
 */

export const BUDGETS = {
  /** Worker requests: 30 % of 100,000. */
  requests: 30_000,
  /** Of those, requests no device's credential carried (`challenge`, `space`, `join/claim`, a refused credential). */
  unauthenticated: 5_000,
  /** D1 rows: 30 % of 100,000 written (the janitor, the sweep and these counters included) and of 5,000,000 read. */
  rowsWritten: 30_000,
  rowsRead: 1_500_000,
  /** R2 Class A (PUTs and lists): 248,000 in 31 days, beside the connector's worst case of 713,000, of the free 1 M a month. */
  classA: 8_000,
  /** R2 Class B (reads): 465,000 in 31 days, beside the connector's 9.3 M, of the free 10 M a month. */
  classB: 15_000,
  /** R2 stored, hard: beside the connector's 8.1 GB, of the free 10 GB. */
  bytes: 900_000_000,
  /** Spaces created. */
  creations: 50,
} as const;

/** One device's share of the day: past either, 429 until 00:00 UTC. */
export const DEVICE_BUDGETS = { requests: 400, rowsRead: 20_000 } as const;

/**
 * What spaces of class `open` may use of the day together, of each budget a request spends. Anyone with a processor can make one
 * (`limits.ts`), so without a share of their own one script could turn the relay off for every student. Past it they wait, and
 * what they still use (requests on their way when it ran out, a device that leaves) counts for nothing against the budgets
 * (`chargedCounts`). Far enough below `NEW_DEVICES_AT` that `open` spaces alone never brake the others.
 */
export const OPEN_SHARE = 1 / 3;

/** What `open` spaces used of the UTC day, as the budgets name it. */
export type OpenCounts = Pick<BudgetCounts, "requests" | "rowsRead" | "rowsWritten" | "classA" | "classB">;

const OPEN_NAMES = ["requests", "rowsRead", "rowsWritten", "classA", "classB"] as const;

/** Whether `open` spaces used up their share of any budget: they wait until 00:00 UTC. */
export const openShareUsed = (counts: OpenCounts): boolean =>
  OPEN_NAMES.some((name) => counts[name] >= BUDGETS[name] * OPEN_SHARE);

/** The counts with each one's share beside it (`<name>_share`), for the alert mail. */
export const openShareNumbers = (counts: OpenCounts): Record<string, number> =>
  Object.fromEntries(
    OPEN_NAMES.flatMap((name) => [
      [name, counts[name]],
      [`${name}_share`, BUDGETS[name] * OPEN_SHARE],
    ]),
  );

/** The relay's counts of the UTC day against `BUDGETS` (bytes: what is stored now). */
export interface BudgetCounts {
  requests: number;
  rowsWritten: number;
  rowsRead: number;
  classA: number;
  classB: number;
  bytes: number;
  creations: number;
}

export type BudgetName = keyof BudgetCounts;

/** 0 nothing refused; 1 no new devices (`POST /space`, `join/claim`); 2 no uploads, labels or codes as well; 3 every relay route. */
export type Step = 0 | 1 | 2 | 3;

const NAMES: readonly BudgetName[] = ["requests", "rowsWritten", "rowsRead", "classA", "classB", "bytes", "creations"];

/** Step 1 comes at this share of any budget but the creations, which stop new devices when used up. */
export const NEW_DEVICES_AT = 0.8;

/** The counts the brake judges: of what `open` spaces used, a part of `counts`, never more than their share. */
export function chargedCounts(counts: BudgetCounts, open: OpenCounts): BudgetCounts {
  const charged = { ...counts };
  for (const name of OPEN_NAMES) charged[name] -= Math.max(0, open[name] - BUDGETS[name] * OPEN_SHARE);
  return charged;
}

/** The step the counts call for, and the budgets that call for it (the highest step's only). */
export function brakeStep(all: BudgetCounts, open: OpenCounts): { step: Step; reasons: BudgetName[] } {
  const counts = chargedCounts(all, open);
  const share = (name: BudgetName) => counts[name] / BUDGETS[name];
  const off = (["requests", "rowsRead", "classB"] as const).filter((name) => share(name) >= 1);
  if (off.length > 0) return { step: 3, reasons: off };
  const writes = (["classA", "rowsWritten"] as const).filter((name) => share(name) >= 1);
  if (writes.length > 0) return { step: 2, reasons: writes };
  const full = NAMES.filter((name) => share(name) >= (name === "creations" ? 1 : NEW_DEVICES_AT));
  return full.length > 0 ? { step: 1, reasons: full } : { step: 0, reasons: [] };
}
