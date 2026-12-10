/**
 * A count per Berlin day and its day, in one row's SET: the day only moves forward. A request that read its day just before
 * midnight and writes just after another wrote the new day (two isolates, two clocks) neither moves the day back nor resets the
 * new day's count; it counts against neither. Four `?`, each bound to the request's day (`dayBinds`).
 */
export const countOnDay = (count: string, day: string): string =>
  `${count} = CASE WHEN ${day} = ? THEN ${count} + 1 WHEN ${day} IS NULL OR ${day} < ? THEN 1 ELSE ${count} END, ` +
  `${day} = MAX(COALESCE(${day}, ?), ?)`;

/** The binds of `countOnDay`'s four `?`. */
export const dayBinds = (day: string): [string, string, string, string] => [day, day, day, day];
