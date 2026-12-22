import {
  countsInChoice,
  gradeInput,
  isDone,
  isPoints,
  MODULE_STATUSES,
  mayBeAdditional,
  moduleScale,
  parseDecimalGrade,
  parseGrade,
  type GradeScale,
  type ModuleFacts,
  type PointsScale,
  type ModuleState,
  type ModuleStatus,
  type SemesterName,
  type TrackChoice,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import {
  Button,
  grade as formatGrade,
  freeGrade,
  gradeDraft,
  markLabel,
  MenuRow,
  MODULE_STATUS_LABEL,
  RowGroup,
  SPACE,
  SwitchRow,
  TextField,
  typedGrade,
  useLayout,
  useToast,
} from "../../ui";
import { attemptChoices, hasExam, isThesis } from "./studyModel";

/** What the field says on each scale: its label, an example, and what it takes when the text isn't a grade. */
const FIELD = {
  grade: {
    steps: { label: "Note", example: "z. B. 2,3", problem: "Nur Noten wie 1,0 · 1,3 · 1,7 … 4,0 oder 5,0." },
    decimal: {
      label: "Anerkannte Note (leer: bestanden)",
      example: "z. B. 2,4",
      problem: "Eine Note von 1,0 bis 4,0, z. B. 2,4.",
    },
  },
} as const;

/** The same on the points scale, its bounds from the scale. A module of several exams has their mean with two decimals (AT Nebenfach Rechtswissenschaft § 18 (3)). */
const pointsField = (scale: PointsScale) => ({
  steps: {
    label: "Punkte",
    example: "z. B. 11 oder 9,25",
    problem: `Punkte von 0 bis ${scale.max}, höchstens zwei Nachkommastellen.`,
  },
  decimal: {
    label: "Anerkannte Punkte (leer: bestanden)",
    example: "z. B. 9,5",
    problem: `Punkte von ${scale.passedFrom} bis ${scale.max}, z. B. 9,5.`,
  },
});

/**
 * The grade field on the module's scale: a grade of it after the module's own exam (grade steps; Punkte 0–18), any grade from
 * the best to the pass limit when recognised (empty: bestanden). Keyed by the stored grade and the input kind, so a grade saved
 * elsewhere or a status change starts it afresh.
 */
function GradeField({
  input,
  stored,
  scale,
  onSave,
}: {
  input: "steps" | "decimal";
  stored: number | undefined;
  scale: GradeScale;
  onSave: (grade: number | undefined) => void;
}) {
  const { pad } = useLayout();
  const points = isPoints(scale);
  const shown = (value: number | undefined) =>
    value === undefined
      ? ""
      : points
        ? gradeDraft(value, scale)
        : input === "decimal"
          ? freeGrade(value)
          : formatGrade(value);
  const [text, setText] = useState(shown(stored));
  const parsed = input === "decimal" ? parseDecimalGrade(text, scale) : parseGrade(text, scale);
  const words = (points ? pointsField(scale) : FIELD.grade)[input];
  const problem = parsed.kind !== "invalid" ? null : words.problem;
  const save = () => {
    if (parsed.kind === "invalid") return;
    const value = parsed.kind === "grade" ? parsed.value : undefined;
    if (value !== stored) onSave(value);
  };
  return (
    <View style={[styles.inset, styles.grade, { paddingHorizontal: pad }]}>
      <View style={styles.flex}>
        <TextField
          label={words.label}
          value={text}
          onChangeText={setText}
          onEndEditing={save}
          placeholder={words.example}
          keyboardType="decimal-pad"
          problem={problem}
        />
      </View>
      <Button label="Sichern" variant="recommended" onPress={save} disabled={!!problem} />
    </View>
  );
}

interface ModuleStatusEditorProps {
  module: ModuleFacts;
  state: ModuleState | undefined;
  catalog: ProgrammeCatalog;
  track: TrackChoice;
  semesters: readonly SemesterName[];
}

/**
 * Compact rows, each opening a native menu: status (asking for the grade on bestanden, nicht bestanden or anerkannt), planned
 * semester, where the module counts, attempt and sitting (modules with an exam); a switch for a Zusatzleistung.
 */
export function ModuleStatusEditor({ module, state, catalog, track, semesters }: ModuleStatusEditorProps) {
  const actions = useActions();
  const toast = useToast();
  const status = state?.status ?? "open";
  const set = (patch: Partial<Omit<ModuleState, "code">>) => void actions.study.setModuleState(module.code, patch);
  const input = gradeInput(module, status);
  const scale = moduleScale(catalog, module.code);
  const choice = countsInChoice(catalog, module, track);
  const exam = hasExam(catalog, module);
  // A place this track doesn't offer (stored under another track) shows where the module counts now.
  const countsIn = choice?.options.some((o) => o.id === state?.countsIn) ? state?.countsIn : choice?.default;

  const setStatus = (next: ModuleStatus) => {
    if (next !== status) set({ status: next });
  };
  const saveGrade = (grade: number | undefined) => {
    set({ grade });
    if (grade !== undefined)
      toast({
        text: `${scale.kind === "points" ? typedGrade(grade, scale) : input === "decimal" ? `Note ${freeGrade(grade)}` : markLabel(grade, scale)} gesichert.`,
      });
  };

  return (
    <RowGroup>
      <MenuRow<ModuleStatus>
        title="Status"
        value={status}
        onChange={setStatus}
        options={MODULE_STATUSES.map((s) => ({ key: s, label: MODULE_STATUS_LABEL[s] }))}
      />
      {input !== "none" ? (
        <GradeField
          key={`${input}:${state?.grade ?? ""}`}
          input={input}
          stored={state?.grade}
          scale={scale}
          onSave={saveGrade}
        />
      ) : null}
      <MenuRow
        // A passed module's semester is when it was taken, not a plan (review o4: "Geplant für WS 2025/26" on a passed one).
        title={isDone(status) ? "Semester" : "Geplant für"}
        value={state?.plannedSemester ?? null}
        placeholder="Wählen"
        onChange={(plannedSemester) => set({ plannedSemester })}
        options={semesters.map((name) => ({ key: name, label: name }))}
      />
      {choice && countsIn ? (
        <MenuRow
          title="Zählt in"
          value={countsIn}
          onChange={(key) => set({ countsIn: key === choice.default ? undefined : key })}
          options={choice.options.map((option) => ({ key: option.id, label: option.name }))}
        />
      ) : null}
      {mayBeAdditional(catalog, module, track) || state?.additional === true ? (
        <SwitchRow
          title="Zusatzleistung"
          detail={state?.additional ? "Steht im Transcript, zählt nicht für ECTS und Note" : "Zählt für ECTS und Note"}
          value={state?.additional === true}
          onChange={(additional) => set({ additional: additional || undefined })}
        />
      ) : null}
      {exam || isThesis(catalog, module.code) ? (
        <MenuRow
          title="Versuch"
          value={String(state?.attempt ?? 1)}
          onChange={(attempt) => set({ attempt: Number(attempt) })}
          options={attemptChoices(catalog, module.code, state?.attempt).map((n) => ({
            key: n,
            label: `${n}. Versuch`,
          }))}
        />
      ) : null}
      {exam ? (
        <MenuRow<"main" | "resit">
          title="Prüfung"
          value={state?.examSitting ?? "main"}
          onChange={(examSitting) => set({ examSitting })}
          options={[
            { key: "main", label: "Haupttermin" },
            { key: "resit", label: "Nachholtermin" },
          ]}
        />
      ) : null}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  inset: { paddingVertical: SPACE.m },
  grade: { flexDirection: "row", gap: SPACE.s, alignItems: "flex-end" },
  flex: { flex: 1 },
});
