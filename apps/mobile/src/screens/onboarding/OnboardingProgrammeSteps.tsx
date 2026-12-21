import {
  familyOf,
  programmeFamilies,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
  type Degree,
  type Programme,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
} from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { RADIUS, Row, RowGroup, Segmented, SelectionRing, SPACE, Txt, useTheme } from "../../ui";
import { useNow } from "../model/useNow";

import { poLabel, poMeta, programmeGroups, renamedLine, rowNames, studyStartChoices } from "../settings/profileChoices";

import { MissingProgramme, type MissingChoice } from "./MissingProgramme";
import { studyYears } from "./onboardingSteps";

/**
 * The programme, stored at once (the catalog and with it the Varianten follow it). The degrees are views of one list; a tab
 * with programmes of several faculties groups them under the faculty. Each programme stands once: the caller picks its PO by the
 * study start (`defaultPo`), and the PO step asks only where two fit. Under the list "Mein Studiengang fehlt" (`MissingProgramme`),
 * where the student picks their programme from the university's list: one the app doesn't have picks the app's restricted mode,
 * one it has picks its family, as a row of the list would. A row leaves out the degree every
 * programme of its tab starts with ("M.Sc." under Master: `rowNames`), so fewer names wrap. A renamed programme has a row under
 * each name, the former one saying what it is called now (`renamedLine`); both rows are the one programme, so both carry its
 * mark, and the study start decides the PO as for any other. Also the Studiengang sheet of Einstellungen.
 */

export function ProgrammeStep({
  onPicked,
  missing,
}: {
  onPicked: (family: ProgrammeFamily) => void;
  missing: MissingChoice;
}) {
  const study = useSnapshotSelector((s) => s.study);
  const families = programmeFamilies();
  // While "Mein Studiengang fehlt" is picked no programme of the list is.
  const current = missing.picked ? null : (familyOf(programmeOf(study.profile), families)?.family ?? null);
  const groups = programmeGroups(families);
  const [degree, setDegree] = useState<Degree>(
    families.find((f) => f.family === current)?.degree ?? groups[0]?.degree ?? "bachelor",
  );
  const shown = groups.find((g) => g.degree === degree) ?? groups[0];
  const sections = shown?.sections ?? [];
  const names = rowNames(sections.flatMap((section) => section.rows.map((one) => one.name)));
  let row = 0;
  return (
    <View style={styles.stack}>
      <Segmented<Degree>
        options={groups.map((g) => ({ key: g.degree, label: g.label }))}
        value={degree}
        onChange={setDegree}
      />
      {sections.map((section) => (
        <RowGroup key={section.faculty} {...(section.label ? { label: section.label } : {})}>
          {section.rows.map((one) => {
            const renamed = renamedLine(one);
            return (
              <Row
                key={`${one.family.family} ${one.name}`}
                title={names[row++] ?? one.name}
                {...(renamed ? { meta: renamed } : {})}
                end={{ kind: "pick", picked: current === one.family.family }}
                onPress={() => onPicked(one.family)}
              />
            );
          })}
        </RowGroup>
      ))}
      <MissingProgramme
        choice={missing}
        onInApp={(programme) => {
          // A programme the app has, found in the university's list: its family, as a pick from the list above. Its tab, so the
          // pick shows.
          const family = familyOf(programme, families);
          if (!family) return;
          setDegree(family.degree);
          onPicked(family);
        }}
      />
    </View>
  );
}

/**
 * The Prüfungsordnung, where the study start leaves two (`poChoices`): the start's own, preselected, and the newer one an earlier
 * student may have switched to. Under them what decides it, so the default doesn't read as a guess. A renamed programme's POs
 * carry the name of each (`poLabel`).
 */
export function PoStep({
  family,
  choices,
  value,
  start,
  onChange,
}: {
  family: ProgrammeFamily;
  choices: readonly Programme[];
  value: ProgrammeId;
  start: SemesterName;
  onChange: (po: ProgrammeId) => void;
}) {
  const own = choices[choices.length - 1];
  return (
    <View style={styles.stack}>
      <RowGroup>
        {choices.map((programme) => {
          const meta = poMeta(programme.po);
          return (
            <Row
              key={programme.id}
              title={poLabel(family, programme)}
              {...(meta ? { meta } : {})}
              end={{ kind: "pick", picked: value === programme.id }}
              onPress={() => onChange(programme.id)}
            />
          );
        })}
      </RowGroup>
      {own ? (
        <Txt variant="meta" tone="muted">
          {`Mit Studienbeginn ${start} studierst du nach der ${poLabel(family, own)}, außer du bist in eine neuere gewechselt.`}
        </Txt>
      ) : null}
    </View>
  );
}

/**
 * The thirteen study starts as a table of study years (`studyYears`): winter semesters on the left, the summer semester after
 * each on the right, newest first, so a student finds the year they began in before the term. Under it the Fachsemester the
 * choice makes of today, so the pick says what it does.
 */
export function StartStep({ value, onChange }: { value: SemesterName; onChange: (start: SemesterName) => void }) {
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  const now = semesterOfDate(today);
  const number = studySemesterNumber({ ...study.profile, studyStart: value, leaveSemesters: [] }, today, now);
  return (
    <View style={styles.stack}>
      <View style={styles.table} accessibilityRole="radiogroup">
        {studyYears(studyStartChoices(today)).map((year) => (
          <View key={year.winter ?? year.summer} style={styles.year}>
            <SemesterCell name={year.winter} chosen={value} onChange={onChange} />
            <SemesterCell name={year.summer} chosen={value} onChange={onChange} />
          </View>
        ))}
      </View>
      <Txt variant="meta" tone="muted">
        {number ? `Jetzt im ${number}. Fachsemester` : `1. Fachsemester ab ${value}`}
      </Txt>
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
  chosen: SemesterName;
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

/**
 * The Varianten of the programme and "noch offen" as rows with a check on the chosen one, the pick list of Studiengang and
 * Unterlagen (the step is left out where there is one Variante).
 */
const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.l },
  half: { flex: 1 },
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
