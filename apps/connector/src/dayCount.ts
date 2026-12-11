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

/**
 * For a cap the same batch checks (`roomOnDay`): a write stamped with an earlier day than the row's is decided on the row's day,
 * admitted only while that day has room and counted on it, so no write passes uncounted. Three `?`, each the request's day.
 */
export const countOnLatest = (count: string, day: string): string =>
  `${count} = CASE WHEN ${day} >= ? THEN ${count} + 1 ELSE 1 END, ${day} = MAX(COALESCE(${day}, ?), ?)`;

/** `countOnLatest`'s admission: a new day, or room on the row's day, its own or a later one. Two `?`: the request's day, the cap. */
export const roomOnDay = (count: string, day: string): string => `(${day} IS NULL OR ${day} < ? OR ${count} < ?)`;
