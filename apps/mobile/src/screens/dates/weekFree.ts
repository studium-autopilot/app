/** Where an iPad's week writes the names of its days without lectures. */
export interface FreeNames {
  /** On the free ground of a day. */
  ground: (string | null)[];
  /** Over the hours, where each of these days holds something. */
  above: (string | null)[];
}

/**
 * Days side by side with one name (`names`) write it once: on the first of them that holds nothing (`busy`), else over the first.
 * "Fronleichnam" was nowhere once a study group stood on it.
 */
export function freeNames(names: readonly (string | null)[], busy: readonly boolean[]): FreeNames {
  const ground: (string | null)[] = names.map(() => null);
  const above: (string | null)[] = names.map(() => null);
  for (let from = 0; from < names.length;) {
    const name = names[from] ?? null;
    let to = from + 1;
    while (to < names.length && names[to] === name) to += 1;
    if (name) {
      const empty = busy.slice(from, to).indexOf(false);
      if (empty >= 0) ground[from + empty] = name;
      else above[from] = name;
    }
    from = to;
  }
  return { ground, above };
}
