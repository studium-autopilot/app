import { moduleColours, semesterOfDate, type IsoDate, type ModuleCode, type Timetable } from "@studium-autopilot/core";
import { useMemo } from "react";
import { useSnapshotSelector } from "../../state/store";
import { useTheme } from "../../ui";
import { useNow } from "./useNow";

export {
  deckTitle,
  examLabel,
  moduleDetailTitle,
  moduleLabel,
  moduleShort,
  moduleTitle,
  weekModuleName,
} from "./moduleNames";

/** Colour indices of the semester's modules (stable all semester), with a fallback order for modules without sessions. */
export function colourIndices(timetable: Timetable, today: IsoDate): ReadonlyMap<ModuleCode, number> {
  return moduleColours(timetable, semesterOfDate(today));
}

/** The module colour of a code this semester; neutral when the module has no sessions. */
export function useModuleColour(): (code: ModuleCode | null | undefined) => string {
  const timetable = useSnapshotSelector((s) => s.timetable);
  const { today } = useNow();
  const theme = useTheme();
  const map = useMemo(() => colourIndices(timetable, today), [timetable, today]);
  return (code) => theme.moduleColour(code ? (map.get(code) ?? 0) : 0);
}
