import { type TrackChoice } from "@studium-autopilot/core";
import { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { RADIUS, Row, RowGroup, SPACE, TextField, ToggleChips, Txt, useLayout } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { trackChoices } from "../settings/profileChoices";
import { GROUP_KIND_LABEL, groupsByKind } from "../settings/sourceText";
import { storageChoices, type StorageRoot } from "../settings/storageText";
import { onboardingGroups } from "./onboardingSteps";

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
export { buildPoPicks, PoStep, ProgrammeStep, StartStep, type PoPick } from "./OnboardingProgrammeSteps";

/**
 * The Varianten of the programme and "noch offen" as rows with a check on the chosen one, the pick list of Studiengang and
 * Unterlagen (the step is left out where there is one Variante).
 */
export function TrackStep({ value, onChange }: { value: TrackChoice; onChange: (track: TrackChoice) => void }) {
  const study = useSnapshotSelector((s) => s.study);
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
  hint,
  gradeProblem,
  withGrade = true,
}: {
  /** The Zielnote's example and problem on the degree's scale (`targetHint`). */
  hint: { example: string; problem: string };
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
          <TextField
            label="Zielnote"
            value={grade}
            onChangeText={onGrade}
            accessibilityLabel="Zielnote"
            placeholder={hint.example}
            keyboardType="decimal-pad"
            problem={gradeProblem ? hint.problem : null}
          />
        </View>
      ) : (
        // The name keeps its half: across the column it was a bar of 800 pt for a few letters.
        <View style={regular ? styles.half : null} />
      )}
    </View>
  );
}

/** The groups to follow, by kind, as chips: university-wide plus the student's own department(s). Each follow is stored at once. */
export function InterestsStep() {
  const interests = useSnapshotSelector((s) => s.interests);
  const actions = useActions();
  const visible = onboardingGroups(interests.groups, interests.departments);
  return (
    <View style={styles.stack}>
      {groupsByKind(visible).map(({ kind, groups }) => (
        <ToggleChips
          key={kind}
          label={GROUP_KIND_LABEL[kind]}
          options={groups.map((g) => ({ key: g.id, label: g.name }))}
          chosen={interests.followedGroups}
          onToggle={(id, on) => void actions.study.followGroup(id, on)}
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
          <Row
            key={key}
            title={label}
            meta={meta}
            end={{ kind: "pick", picked: value === key }}
            onPress={() => onChange(key)}
          />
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

const CELL_FRAME = 1;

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
