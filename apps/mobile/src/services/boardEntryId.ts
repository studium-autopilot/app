import type { Stamp } from "../data/stamp";
import { randomId } from "./randomId";

/** Ids of one day sort in the order the entries were made (core `byDate`); `index`: the place among those of one write. */
export const entryId = (at: Stamp, random: () => number, index = 0): string =>
  `${at.at.toString(36).padStart(9, "0")}-${index.toString(36).padStart(2, "0")}${randomId(random, 6)}`;

/** When the entry of this id was made; the start of time for an id of another form. */
export const madeAt = (id: string): number => Number.parseInt(id.slice(0, 9), 36) || 1;
