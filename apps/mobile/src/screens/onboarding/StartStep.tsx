import {
  degreeOf,
  nextSemester,
  parseSemesterName,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
  type SemesterName,
} from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, RADIUS, SelectionRing, SPACE, Txt, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { olderPoNote, studyStartChoices } from "../settings/profileChoices";

/**
 * The study starts as a table of study years, newest first: the winter semester on the left and the summer semester that
 * follows it on the right, as a student counts ("angefangen im Winter 2024"). A study year whose other half lies outside the
 * choices has an empty cell there.
 */
function studyYears(
  choices: readonly SemesterName[],
): { winter: SemesterName | null; summer: SemesterName | null }[] {
  const years = new Map<number, { winter: SemesterName | null; summer: SemesterName | null }>();
  for (const name of choices) {
    const id = parseSemesterName(name);
    if (!id) continue;
    // A summer semester belongs to the study year that began the October before.
    const year = id.term === "winter" ? id.year : id.year - 1;
    const row = years.get(year) ?? { winter: null, summer: null };
    years.set(year, id.term === "winter" ? { ...row, winter: name } : { ...row, summer: name });
  }
  return [...years.entries()].sort(([a], [b]) => b - a).map(([, row]) => row);
}

/**
 * The study starts as a table of study years (`studyYears`): winter semesters on the left, the summer semester after each on
 * the right, newest first, so a student finds the year they began in before the term; "Frühere Jahre" opens six more years at a
 * time. Under it the Fachsemester the choice makes of today, so the pick says what it does. For a start older than every PO the
 * app has of the programme (or of a part of the degree) the year says so right under it, where a long list can't hide it. Also
 * the Studienbeginn sheet of Einstellungen, where the Urlaubssemester (`leave`) count.
 */
export function StartStep({
  value,
  leave = [],
  onChange,
}: {
  value: SemesterName | null;
  leave?: readonly SemesterName[];
  onChange: (start: SemesterName) => void;
}) {
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  const [opened, setOpened] = useState<SemesterName | null>(null);
  const choices = studyStartChoices(
    today,
    [value, opened].filter((name) => name !== null),
  );
  const earlier = nextSemester(choices.at(-1) ?? semesterOfDate(today), -1);
  const now = semesterOfDate(today);
  const number = studySemesterNumber({ ...study.profile, studyStart: value, leaveSemesters: leave }, today, now);
  const parts = degreeOf(study.profile)?.parts ?? [programmeOf(study.profile)];
  const notes = value ? parts.map((id) => olderPoNote(id, value)).filter((note) => note !== null) : [];
  return (
    <View style={styles.stack}>
      <View style={styles.table} accessibilityRole="radiogroup">
        {studyYears(choices).map((year) => (
          <Fragment key={year.winter ?? year.summer}>
            <View style={styles.year}>
              <SemesterCell name={year.winter} chosen={value} onChange={onChange} />
              <SemesterCell name={year.summer} chosen={value} onChange={onChange} />
            </View>
            {value !== null && (year.winter === value || year.summer === value)
              ? notes.map((note) => (
                  <Txt key={note} variant="meta" tone="muted">
                    {note}
                  </Txt>
                ))
              : null}
          </Fragment>
        ))}
      </View>
      <Button label="Frühere Jahre" onPress={() => setOpened(earlier)} />
      {value ? (
        <Txt variant="meta" tone="muted">
          {number ? `Jetzt im ${number}. Fachsemester` : `1. Fachsemester ab ${value}`}
        </Txt>
      ) : null}
    </View>
  );
}

/** A cell of the study start table: the chosen one on the `selection` tone, as a chosen chip; an empty cell keeps its place. */
function SemesterCell({
  name,
  chosen,
  onChange,
}: {
  name: SemesterName | null;
  chosen: SemesterName | null;
  onChange: (start: SemesterName) => void;
}) {
  const { colors } = useTheme();
  // An empty cell takes a cell's frame and padding unseen: flex shares out the room after them, so a lone cell would grow wider.
  if (!name) return <View style={[styles.cellSlot, styles.cell, styles.emptyCell]} />;
  const selected = name === chosen;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        void Haptics.selectionAsync();
        onChange(name);
      }}
      style={({ pressed }) => [
        styles.cellSlot,
        styles.cell,
        {
          borderColor: selected ? colors.selection : colors.borderStrong,
          backgroundColor: selected ? colors.selection : pressed ? colors.surface2 : colors.card,
        },
      ]}
    >
      <Txt variant="title500" tone={selected ? "onSelection" : "text"} tabular center>
        {name}
      </Txt>
      {selected ? <SelectionRing radius={RADIUS.control} over={CELL_FRAME} /> : null}
    </Pressable>
  );
}

/** A cell's frame: the unchosen one's line, which a chosen one's ring covers. */
const CELL_FRAME = 1;

const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
  table: { gap: SPACE.s },
  year: { flexDirection: "row", gap: SPACE.s },
  // Taller than a form's chip: these are the step's whole answer, at a tap target's height and more.
  cellSlot: { flex: 1, minHeight: 48 },
  cell: {
    borderWidth: CELL_FRAME,
    borderRadius: RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACE.s,
  },
  emptyCell: { borderColor: "transparent" },
});
