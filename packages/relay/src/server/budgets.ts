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
  /** R2 Class A (PUTs and lists): 248,000 in 31 days, beside the connector's worst case of 558,000, of the free 1 M a month. */
  classA: 8_000,
  /** R2 Class B (reads): 465,000 in 31 days, beside the connector's 9.3 M, of the free 10 M a month. */
  classB: 15_000,
  /** R2 stored, hard: beside the connector's 9 GB, of the free 10 GB. */
  bytes: 900_000_000,
  /** Spaces created. */
  creations: 50,
} as const;

/** One device's share of the day: past either, 429 until 00:00 UTC. */
export const DEVICE_BUDGETS = { requests: 400, rowsRead: 20_000 } as const;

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

/** 0 nothing refused; 1 no new devices (`POST /space`, `join/claim`); 2 no file PUTs as well; 3 every relay route. */
export type Step = 0 | 1 | 2 | 3;

const NAMES: readonly BudgetName[] = ["requests", "rowsWritten", "rowsRead", "classA", "classB", "bytes", "creations"];

/** Step 1 comes at this share of any budget but the creations, which stop new devices when used up. */
export const NEW_DEVICES_AT = 0.8;
/** The hourly check mails `relay_budget_half` at this share. */
export const HALF = 0.5;

/** The step the counts call for, and the budgets that call for it (the highest step's only). */
export function brakeStep(counts: BudgetCounts): { step: Step; reasons: BudgetName[] } {
  const share = (name: BudgetName) => counts[name] / BUDGETS[name];
  const off = (["requests", "rowsRead", "classB"] as const).filter((name) => share(name) >= 1);
  if (off.length > 0) return { step: 3, reasons: off };
  const writes = (["classA", "rowsWritten"] as const).filter((name) => share(name) >= 1);
  if (writes.length > 0) return { step: 2, reasons: writes };
  const full = NAMES.filter((name) => share(name) >= (name === "creations" ? 1 : NEW_DEVICES_AT));
  return full.length > 0 ? { step: 1, reasons: full } : { step: 0, reasons: [] };
}

/** The budgets at half or more. */
export const budgetsAtHalf = (counts: BudgetCounts): BudgetName[] => NAMES.filter((name) => counts[name] >= HALF * BUDGETS[name]);
