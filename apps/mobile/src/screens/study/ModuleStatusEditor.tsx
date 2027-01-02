import {
  countsInChoice,
  gradeInput,
  isDone,
  isPoints,
  MODULE_STATUSES,
  mayBeAdditional,
  moduleScale,
  type GradeScale,
  type ModuleFacts,
  type ModuleState,
  type ModuleStatus,
  type SemesterName,
  type TrackChoice,
  type ProgrammeCatalog,
  unitOf,
} from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import { planElsewhere } from "../model/planElsewhere";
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
  unitName,
} from "../../ui";
import { attemptChoices, hasExam, isThesis, statusPatch } from "./studyModel";
import { moduleGradeField, validateModuleGrade, type GradedModuleStatus } from "./targetText";

/**
 * The grade field on the module's scale: a passing grade when passed, a failing grade when failed, any passing decimal grade when
 * recognised (empty: bestanden). Keyed by status, input kind and stored grade, so a grade saved elsewhere or a status change
 * starts it afresh.
 */
function GradeField({
  status,
  input,
  stored,
  scale,
  focus,
  onSave,
}: {
  status: GradedModuleStatus;
  input: "steps" | "decimal";
  stored: number | undefined;
  scale: GradeScale;
  /** The status was just chosen here: the grade is what comes next, so the keyboard is up for it. */
  focus: boolean;
  onSave: (grade: number | undefined) => void;
}) {
  const { pad } = useLayout();
  const points = isPoints(scale);
  const shown = (value: number | undefined) =>
    value === undefined
      ? ""
      : points || scale.twoDecimals
        ? gradeDraft(value, scale)
        : input === "decimal"
          ? freeGrade(value)
          : formatGrade(value);
  const [text, setText] = useState(shown(stored));
  const validated = validateModuleGrade(text, status, scale);
  const words = moduleGradeField(status, scale);
  const problem = validated.kind === "invalid" ? validated.problem : null;
  const save = () => {
    if (validated.kind === "invalid") return;
    const value = validated.kind === "grade" ? validated.value : undefined;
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
          autoFocus={focus}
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

  const [chosen, setChosen] = useState<ModuleStatus | null>(null);
  const setStatus = (next: ModuleStatus) => {
    if (next === status) return;
    setChosen(next);
    set(statusPatch(catalog, module, state, next, chosen === "failed"));
  };
  const saveGrade = (grade: number | undefined) => {
    setChosen(null);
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
      {input !== "none" && (status === "passed" || status === "failed" || status === "recognised") ? (
        <GradeField
          key={`${status}:${input}:${state?.grade ?? ""}`}
          status={status}
          input={input}
          stored={state?.grade}
          scale={scale}
          focus={chosen === status}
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
          detail={`${state?.additional ? "Steht im Transcript, zählt nicht" : "Zählt"} für ${unitName(unitOf(catalog))} und Note`}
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
      {/* A state exam has no Nachholtermin, and the faculty's are in its own portal: chosen here, it hid the exam's days. */}
      {exam && !planElsewhere(catalog).exams ? (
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
