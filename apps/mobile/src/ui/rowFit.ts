/**
 * How many rows of a list fit a place of `room` points, whole: `bottoms` are the rows' lower edges measured from the list's top
 * (hairlines included), `more` the height of the row that names the rest ("4 weitere Fristen"). All of them when they fit,
 * else as many as leave room for that row. A column beside another never scrolls on its own (Philip, 11.11.: "Mich hat das
 * gestört, wo zwei Spalten nebeneinander waren, die unabhängig voneinander scrollbar sind"): it shows what fits and offers
 * the rest.
 */
export function fitRows(bottoms: readonly number[], room: number, more: number): number {
  const last = bottoms[bottoms.length - 1];
  if (last === undefined || last <= room) return bottoms.length;
  let count = 0;
  while (count < bottoms.length && (bottoms[count] ?? Infinity) + more <= room) count++;
  return count;
}
