import { PROGRAMMES, programmeOf, semesterOfDate, studySemesterNumber, type Degree, type ProgrammeId, type SemesterName, type TrackChoice } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { Segmented } from "../../ui/Segmented";
import { SelectionRing } from "../../ui/SelectionRing";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { RADIUS, SPACE } from "../../ui/theme";
import { ToggleChips } from "../../ui/ToggleChips";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import { deviceWord } from "../settings/deviceWord";
import { programmeGroups, rowNames, studyStartChoices, trackChoices } from "../settings/profileChoices";
import { GROUP_KIND_LABEL, groupsByKind } from "../settings/sourceText";
import { storageChoices, type StorageRoot } from "../settings/storageText";
import { MissingProgramme, type MissingChoice } from "./MissingProgramme";
import { studyYears } from "./onboardingSteps";

/**
 * The programme, stored at once (the catalog and with it the Varianten follow it). The degrees are views of one list, so a
 * phone shows the longest of them (ten Master programmes) without scrolling; under it "Mein Studiengang fehlt" with its name
 * (`MissingProgramme`), which picks the app's restricted mode for a programme it doesn't have. A row leaves out the degree every
 * programme of its tab starts with ("M.Sc." under Master: `rowNames`), so fewer names wrap. Also the Studiengang sheet of
 * Einstellungen.
 */
export function ProgrammeStep({ onPicked, missing }: { onPicked: (programme: ProgrammeId) => void; missing: MissingChoice }) {
  const { study } = useSnapshot();
  // While "Mein Studiengang fehlt" is picked no programme of the list is.
  const current = missing.picked ? null : programmeOf(study.profile);
  const groups = programmeGroups(PROGRAMMES);
  const [degree, setDegree] = useState<Degree>(PROGRAMMES.find((p) => p.id === current)?.degree ?? groups[0]?.degree ?? "bachelor");
  const shown = groups.find((g) => g.degree === degree) ?? groups[0];
  const programmes = shown?.programmes ?? [];
  const names = rowNames(programmes.map((p) => p.name));
  return (
    <View style={styles.stack}>
      <Segmented<Degree> options={groups.map((g) => ({ key: g.degree, label: g.label }))} value={degree} onChange={setDegree} />
      <RowGroup>
        {programmes.map((programme, i) => (
          <Row key={programme.id} title={names[i] ?? programme.name} end={{ kind: "pick", picked: current === programme.id }} onPress={() => onPicked(programme.id)} />
        ))}
      </RowGroup>
      <MissingProgramme
        choice={missing}
        onInApp={(programme) => {
          // Its tab, so the pick shows.
          setDegree((tab) => PROGRAMMES.find((p) => p.id === programme)?.degree ?? tab);
          onPicked(programme);
        }}
      />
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
  const { study } = useSnapshot();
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
function SemesterCell({ name, chosen, onChange }: { name: SemesterName | null; chosen: SemesterName; onChange: (start: SemesterName) => void }) {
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
        { borderColor: selected ? colors.selection : colors.borderStrong, backgroundColor: selected ? colors.selection : pressed ? colors.surface2 : colors.card },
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
export function TrackStep({ value, onChange }: { value: TrackChoice; onChange: (track: TrackChoice) => void }) {
  const { study } = useSnapshot();
  return (
    <RowGroup>
      {trackChoices(study.catalog).map(({ key, label }) => (
        <Row key={key} title={label} end={{ kind: "pick", picked: value === key }} onPress={() => onChange(key)} />
      ))}
    </RowGroup>
  );
}

/**
 * "Über dich": the Vorname for Heute's greeting and the Zielnote, both optional, as Obsidian's Einrichtung asked them. On an
 * iPad side by side: a name and a grade across a whole column were two bars of 800 pt for a few letters. Without `withGrade` (a
 * programme the app doesn't have yet, which has no Gesamtnote to aim at) the Vorname alone.
 */
export function AboutStep({
  name,
  onName,
  grade,
  onGrade,
  gradeProblem,
  withGrade = true,
}: {
  name: string;
  onName: (name: string) => void;
  grade: string;
  onGrade: (grade: string) => void;
  gradeProblem: boolean;
  withGrade?: boolean;
}) {
  const { regular } = useLayout();
  return (
    <View style={regular ? styles.pair : styles.stack}>
      <View style={regular ? styles.half : null}>
      <TextField
        label="Vorname"
        value={name}
        onChangeText={onName}
        accessibilityLabel="Vorname"
        placeholder="z. B. Lena"
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType={withGrade ? "next" : "done"}
      />
      </View>
      {withGrade ? (
        <View style={regular ? styles.half : null}>
        <TextField label="Zielnote" value={grade} onChangeText={onGrade} accessibilityLabel="Zielnote" placeholder="z. B. 2,0" keyboardType="decimal-pad" problem={gradeProblem ? "Eine Note von 1,0 bis 4,0." : null} />
        </View>
      ) : (
        // The name keeps its half: across the column it was a bar of 800 pt for a few letters.
        <View style={regular ? styles.half : null} />
      )}
    </View>
  );
}

/** The groups to follow, by kind, as chips: as rows the 23 groups ran three phone screens long. Each follow is stored at once. */
export function InterestsStep() {
  const { interests } = useSnapshot();
  const actions = useActions();
  return (
    <View style={styles.stack}>
      {groupsByKind(interests.groups).map(({ kind, groups }) => (
        <ToggleChips
          key={kind}
          label={GROUP_KIND_LABEL[kind]}
          options={groups.map((g) => ({ key: g.id, label: g.name }))}
          chosen={interests.followedGroups}
          onToggle={(id, on) => void actions.followGroup(id, on)}
        />
      ))}
    </View>
  );
}

/** The places to choose from; where there is one (the Windows app's folder) it only says where the documents go. */
export function StorageStep({ value, onChange }: { value: StorageRoot; onChange: (root: StorageRoot) => void }) {
  const choices = storageChoices(deviceWord());
  return (
    <RowGroup>
      {choices.map(({ key, label, meta }) =>
        choices.length > 1 ? (
          <Row key={key} title={label} meta={meta} end={{ kind: "pick", picked: value === key }} onPress={() => onChange(key)} />
        ) : (
          <Row key={key} symbol={{ name: "folder" }} title={label} meta={meta} />
        ),
      )}
    </RowGroup>
  );
}

/**
 * The last step: what the login opens, then user name and password ("demo" enters demo mode) and the way out of a problem;
 * "Verbinden" and "Später" are the step's buttons (`useUniLogin`). The line says why the step asks for a password at all:
 * without it these three stay locked.
 */
export function LoginStep({ fields, remedy }: { fields: ReactNode; remedy: ReactNode }) {
  return (
    <View style={styles.stack}>
      <Txt variant="body" tone="muted">
        Für Unterlagen, Stundenplan und Postfach
      </Txt>
      {fields}
      {remedy}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.l },
  half: { flex: 1 },
  table: { gap: SPACE.s },
  year: { flexDirection: "row", gap: SPACE.s },
  // Taller than a form's chip: these are the step's whole answer, at a tap target's height and more.
  cellSlot: { flex: 1, minHeight: 48 },
  cell: { borderWidth: CELL_FRAME, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.s },
  emptyCell: { borderColor: "transparent" },
});
