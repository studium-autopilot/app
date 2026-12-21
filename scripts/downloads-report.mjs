// Reading Apple's daily sales summary (report version 1_1) into downloads per kind, for scripts/downloads.mjs.

/** Apple's product type identifiers for an iOS app: 1 iPhone, 1F universal, 1T iPad; 3… a redownload, 7… an update. */
const KINDS = [
  ["new", /^1[FT]?$/],
  ["redownload", /^3[FT]?$/],
  ["update", /^7[FT]?$/],
];

export const emptyDay = () => ({ new: 0, redownload: 0, update: 0 });

/** One day's report (tab-separated, header first) → that app's units per kind. Rows of other products don't count. */
export function readSummary(tsv, appId) {
  const [head, ...rows] = tsv
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const col = (name) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`the sales report has no column "${name}"`);
    return i;
  };
  const [type, units, id] = [col("Product Type Identifier"), col("Units"), col("Apple Identifier")];
  const day = emptyDay();
  for (const row of rows) {
    if (row[id] !== appId) continue;
    const kind = KINDS.find(([, pattern]) => pattern.test(row[type]))?.[0];
    if (kind) day[kind] += Number(row[units]);
  }
  return day;
}

/** Apple answers 404 both for a day without downloads and for a report not out yet; only its text tells them apart. */
export function missingReport(detail) {
  if (/no sales for the date/i.test(detail)) return "none";
  if (/not available yet/i.test(detail)) return "pending";
  return null;
}

/** Days known so far → the sums, the last day up to which every day is known, and the days still missing. */
export function totals(days, wanted) {
  const sum = emptyDay();
  const missing = wanted.filter((date) => !days[date]);
  for (const date of wanted) for (const kind of Object.keys(sum)) sum[kind] += days[date]?.[kind] ?? 0;
  const firstMissing = wanted.findIndex((date) => !days[date]);
  const through = firstMissing < 0 ? wanted.at(-1) : wanted[firstMissing - 1];
  return { ...sum, through: through ?? null, missing };
}
