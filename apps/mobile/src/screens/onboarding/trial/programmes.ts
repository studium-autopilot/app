import {
  familyOf,
  partOptions,
  partSlot,
  programmeFamilies,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
  type Degree,
  type ProgrammeFamily,
} from "@studium-autopilot/core";
import { useState } from "react";
import { useSnapshotSelector } from "../../../state/store";
import { desktopScreens } from "../../../native/desktopPlatform";
import { useNow } from "../../model/useNow";
import {
  partInSlot,
  partSections,
  programmeGroups,
  renamedLine,
  rowNames,
  type PickerRow,
} from "../../settings/profileChoices";
import { programmeHits } from "../../settings/programmeHits";
import { programmePickerMatches } from "../../settings/ProgrammePicker";
import {
  IN_APP_META,
  missingProgrammeNote,
  noProgrammeInAppText,
  noProgrammeText,
  programmeMoreText,
} from "../../settings/programmeText";
import { offersSuggestions } from "../../settings/suggestionText";
import type { FirstStart } from "./firstStart";

/** One line to choose, in whatever shape a design gives it. */
export interface Choice {
  key: string;
  title: string;
  meta?: string;
  picked: boolean;
  onPress: () => void;
}

export interface ChoiceGroup {
  key: string;
  label: string | null;
  choices: Choice[];
}

/** The programme page's lists: the degrees with their programmes, what the search finds, and the one the app doesn't have. */
export function useProgrammeChoices(start: FirstStart, onPicked: (clear: () => void) => void) {
  const profile = useSnapshotSelector((s) => s.study.profile);
  const [query, setQuery] = useState("");
  const families = programmeFamilies();
  const current = start.other || start.unanswered ? null : (familyOf(programmeOf(profile), families)?.family ?? null);
  const pick = (family: ProgrammeFamily) => {
    start.pickProgramme(family);
    onPicked(() => setQuery(""));
  };
  const choice = (row: PickerRow, title: string): Choice => {
    const meta = renamedLine(row);
    return {
      key: `${row.family.family} ${row.name}`,
      title,
      ...(meta ? { meta } : {}),
      picked: current === row.family.family,
      onPress: () => pick(row.family),
    };
  };
  const degrees = programmeGroups(families).map(({ degree, label, sections }) => {
    const names = rowNames(sections.flatMap((section) => section.rows.map((row) => row.name)));
    let n = 0;
    return {
      degree,
      label,
      groups: sections.map((section): ChoiceGroup => ({
        key: section.faculty,
        label: section.label,
        choices: section.rows.map((row) => choice(row, names[n++] ?? row.name)),
      })),
    };
  });
  const typed = query.trim() !== "";
  const hits = programmeHits(query)?.map((row) => choice(row, row.name)) ?? [];
  // With "Mein Studiengang fehlt" picked the search goes through every programme of the university.
  const all = start.other ? programmePickerMatches(query, "") : null;
  const missing: Choice[] =
    all?.hits.map((programme) => ({
      key: programme.name,
      title: programme.name,
      ...(programme.inApp ? { meta: IN_APP_META } : {}),
      picked: programme.name === start.missingName,
      onPress: () => {
        const family = programme.inApp ? familyOf(programme.inApp, families) : undefined;
        if (family) start.pickProgramme(family);
        else start.setMissingName(programme.name);
        onPicked(() => setQuery(""));
      },
    })) ?? [];
  const found = start.other ? missing : hits;
  return {
    query,
    setQuery,
    typed,
    found,
    /** Under what was found: more than shown, or nothing. */
    note: !typed
      ? null
      : found.length === 0
        ? start.other
          ? noProgrammeText(query)
          : noProgrammeInAppText(query)
        : all?.more
          ? programmeMoreText(all.more)
          : null,
    degrees,
    degreeOf: (families.find((family) => family.family === current)?.degree ?? null) as Degree | null,
    missingNote: missingProgrammeNote(offersSuggestions(desktopScreens())),
  };
}

/** The second part's subjects by faculty, and "Mein Fach fehlt" at the end. */
export function partGroups(start: FirstStart, onPicked: () => void): ChoiceGroup[] {
  const { degree } = start;
  const slot = degree && partSlot(degree.frame);
  const head = degree?.parts[0];
  if (!degree || !slot || head === undefined) return [];
  const options = partOptions(degree.frame, slot, [head]);
  const chosen = partInSlot(degree);
  const current = chosen === undefined ? null : (familyOf(chosen, programmeFamilies(options))?.family ?? null);
  const pick = (family: ProgrammeFamily | null) => () => {
    start.pickPart(family);
    onPicked();
  };
  return [
    ...partSections(options).map((section) => ({
      key: section.faculty as string,
      label: section.label,
      choices: section.rows.map((row) => ({
        key: `${row.family.family}:${row.name}`,
        title: row.name,
        picked: current === row.family.family,
        onPress: pick(row.family),
      })),
    })),
    {
      key: "missing",
      label: null,
      choices: [{ key: "missing", title: "Mein Fach fehlt", picked: chosen === undefined, onPress: pick(null) }],
    },
  ];
}

/** "3. Fachsemester" today for a study start, null before it. */
export function useStudySemester(studyStart: string): number | null {
  const { today } = useNow();
  const profile = useSnapshotSelector((s) => s.study.profile);
  return studySemesterNumber(
    { ...profile, studyStart: studyStart as NonNullable<typeof profile.studyStart>, leaveSemesters: [] },
    today,
    semesterOfDate(today),
  );
}
