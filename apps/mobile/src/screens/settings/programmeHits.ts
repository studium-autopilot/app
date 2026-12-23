import { programmeFamilies, searchProgrammes } from "@studium-autopilot/core";
import { programmeGroups, type PickerRow } from "./profileChoices";

let rows: readonly PickerRow[] | null = null;

/** Every row of the picker's tabs, made once: the catalogs are bundled, and the search keeps its index per row. */
function pickerRows(): readonly PickerRow[] {
  rows ??= programmeGroups(programmeFamilies()).flatMap((group) => group.sections.flatMap((section) => section.rows));
  return rows;
}

/** The picker's programmes that `query` finds, of every degree, best first; null while nothing is typed. */
export function programmeHits(query: string): readonly PickerRow[] | null {
  if (query.trim() === "") return null;
  return searchProgrammes(query, Number.POSITIVE_INFINITY, pickerRows()).hits;
}
