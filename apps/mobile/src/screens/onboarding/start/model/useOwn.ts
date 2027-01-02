import {
  catalogOf,
  isOtherProgramme,
  type ProgrammeCatalog,
  type StudyProfile,
  type TrackChoice,
} from "@studium-autopilot/core";
import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import { planOf } from "../../planModel";
import type { LaneModule } from "../world/lanes";
import { startOf } from "./useFirstStart";

/** As many of a semester's modules as a week has room for, and the colours they take in turn. */
const MODULES = 7;
const COLOURS = 6;

/** The semester the student stands in, as far as they have said it: what their week is made of. */
export interface Own {
  semester: number;
  /** The semester whose road lies in the middle; the others lie beside it. */
  first: number;
  track: TrackChoice;
  catalog: ProgrammeCatalog;
  /** Who they are once all of it is stored. */
  profile: StudyProfile;
  /** What the plan has in this semester, for a programme whose hours aren't published. */
  modules: readonly LaneModule[];
  /** What this semester holds hangs on a Variante: the student hasn't said one, or said that it is open. */
  open: boolean;
  /** They haven't said anything of it yet. */
  unsaid: boolean;
}

/** Null while the semester isn't said, and for a programme the app doesn't have. */
export function useOwn(input: { semester: number | null; first: number; track: TrackChoice | null }): Own | null {
  const { semester, first } = input;
  const track = input.track ?? "open";
  const unsaid = input.track === null;
  const { profile, answered } = useSnapshotSelector(
    // Once the student is set up, as the demo's sign-in does it, a profile without a programme is an EcoBA one (`programmeOf`).
    (s) => ({ profile: s.study.profile, answered: s.onboarded || s.study.profile.programme !== undefined }),
    shallowEqual,
  );
  const { today } = useNow();
  return useMemo(() => {
    if (semester === null || !answered || isOtherProgramme(profile)) return null;
    const catalog = catalogOf(profile);
    const blocks = planOf({ catalog, profile }, track)?.find((one) => one.n === semester)?.blocks ?? [];
    const names = [...new Set(blocks.filter((block) => !block.open).map((block) => block.name))];
    return {
      ...{ semester, first, track, catalog },
      profile: { ...profile, studyStart: startOf(today, semester), track, leaveSemesters: [] },
      modules: names.slice(0, MODULES).map((name, i) => ({ name, colour: (i % COLOURS) + 1 })),
      open: blocks.some((block) => block.open),
      unsaid,
    };
  }, [semester, first, track, unsaid, profile, answered, today]);
}
