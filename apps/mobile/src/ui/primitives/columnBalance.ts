/**
 * Items of different heights in `columns` columns of about equal length: the tallest first, each into the column that is
 * shortest so far (the leftmost of equals); then each column in the items' order, and the columns by their first item, so the
 * list still begins top left. Rows of equal height left a short card half empty and a lone last card beside empty cells, and
 * filling in the list's order left the last column a card short. Returns the indices per column; `heights` are estimates in any
 * unit (lines).
 */
export function balanceColumns(heights: readonly number[], columns: number): number[][] {
  const result = Array.from({ length: Math.max(1, columns) }, () => ({ items: [] as number[], length: 0 }));
  const tallestFirst = heights.map((_, i) => i).sort((a, b) => (heights[b] ?? 0) - (heights[a] ?? 0) || a - b);
  for (const index of tallestFirst) {
    const shortest = result.reduce((best, column) => (column.length < best.length ? column : best));
    shortest.items.push(index);
    shortest.length += heights[index] ?? 0;
  }
  return inOrder(result.map((column) => column.items));
}

/** `evenColumns` tries every split while columns^items stays under this (12 items in 3 columns, 9 in 4): a few milliseconds. */
const EXACT_SPLITS = 600_000;

/**
 * The same for measured heights (points, each with its gap below): of all splits the one whose longest column is shortest, of
 * those the one whose shortest column is longest, so the columns end as close together as the items allow. Tallest-first
 * left Kontakte's seven offices 177 pt apart where a split 86 pt apart existed (review o3). A column clearly shorter than the
 * others goes last, where a short column reads as the end of the list rather than a gap in it; the others keep the list's
 * order. More items than that, `balanceColumns`.
 */
export function evenColumns(heights: readonly number[], columns: number): number[][] {
  const count = Math.max(1, columns);
  if (count ** heights.length > EXACT_SPLITS) return balanceColumns(heights, count);
  const tallestFirst = heights.map((_, i) => i).sort((a, b) => (heights[b] ?? 0) - (heights[a] ?? 0) || a - b);
  const sums: number[] = Array.from({ length: count }, () => 0);
  const column: number[] = heights.map(() => 0);
  let best: { longest: number; shortest: number; column: number[] } | null = null;
  // Columns are interchangeable, so an item opens at most one new column: each split is tried once.
  const visit = (n: number, used: number) => {
    const longest = Math.max(...sums);
    if (best && longest > best.longest + 0.5) return;
    if (n === tallestFirst.length) {
      const shortest = Math.min(...sums);
      if (!best || longest < best.longest - 0.5 || shortest > best.shortest + 0.5)
        best = { longest, shortest, column: [...column] };
      return;
    }
    const item = tallestFirst[n] as number;
    for (let c = 0; c < Math.min(count, used + 1); c++) {
      sums[c] = (sums[c] as number) + (heights[item] ?? 0);
      column[item] = c;
      visit(n + 1, Math.max(used, c + 1));
      sums[c] = (sums[c] as number) - (heights[item] ?? 0);
    }
  };
  visit(0, 0);
  const chosen = (best as { column: number[] } | null)?.column ?? column;
  const split = inOrder(
    Array.from({ length: count }, (_, c) => heights.map((_, i) => i).filter((i) => chosen[i] === c)),
  );
  const length = (items: readonly number[]) => items.reduce((sum, i) => sum + (heights[i] ?? 0), 0);
  const lengths = split.map(length);
  const shortest = lengths.indexOf(Math.min(...lengths));
  const clearly = lengths.every((l, i) => i === shortest || l - (lengths[shortest] ?? 0) >= SHORT_BY);
  return clearly && split[shortest]?.length
    ? [...split.filter((_, i) => i !== shortest), split[shortest] as number[]]
    : split;
}

/** A column this much shorter than every other goes last (`evenColumns`). */
const SHORT_BY = 24;

/** Each column in the items' order, the columns by their first item (empty ones last). */
function inOrder(columns: number[][]): number[][] {
  return columns
    .map((items) => [...items].sort((a, b) => a - b))
    .sort((a, b) => (a[0] ?? Infinity) - (b[0] ?? Infinity));
}
