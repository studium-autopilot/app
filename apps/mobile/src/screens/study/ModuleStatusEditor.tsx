import {
  countsInChoice, gradeInput, isDone, MODULE_STATUSES, mayBeAdditional, parseDecimalGrade, parseGrade,
  type ModuleFacts, type ModuleState, type ModuleStatus, type ProgrammeCatalog, type SemesterName, type TrackChoice,
} from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import { Button } from "../../ui/Button";
import { freeGrade, grade as formatGrade } from "../../ui/format";
import { MODULE_STATUS_LABEL } from "../../ui/labels";
import { MenuRow } from "../../ui/MenuRow";
import { RowGroup } from "../../ui/RowGroup";
import { SwitchRow } from "../../ui/SwitchRow";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { useLayout } from "../../ui/useLayout";
import { hasExam, isThesis } from "./studyModel";

const ATTEMPTS = ["1", "2", "3"] as const;

/**
 * The grade field: grade steps after the module's own exam, any grade 1,0–4,0 when recognised (empty: bestanden). Keyed by the
 * stored grade and the input kind, so a grade saved elsewhere or a status change starts it afresh.
 */
function GradeField({ input, stored, catalog, onSave }: { input: "steps" | "decimal"; stored: number | undefined; catalog: ProgrammeCatalog; onSave: (grade: number | undefined) => void }) {
  const { pad } = useLayout();
  const shown = (value: number | undefined) => (value === undefined ? "" : input === "decimal" ? freeGrade(value) : formatGrade(value));
  const [text, setText] = useState(shown(stored));
  const parsed = input === "decimal" ? parseDecimalGrade(text, catalog.grades) : parseGrade(text, catalog.grades.steps);
  const problem = parsed.kind !== "invalid" ? null : input === "decimal" ? "Eine Note von 1,0 bis 4,0, z. B. 2,4." : "Nur Noten wie 1,0 · 1,3 · 1,7 … 4,0 oder 5,0.";
  const save = () => {
    if (parsed.kind === "invalid") return;
    const value = parsed.kind === "grade" ? parsed.value : undefined;
    if (value !== stored) onSave(value);
  };
  return (
    <View style={[styles.inset, styles.grade, { paddingHorizontal: pad }]}>
      <View style={styles.flex}>
        <TextField
          label={input === "decimal" ? "Anerkannte Note (leer: bestanden)" : "Note"}
          value={text}
          onChangeText={setText}
          onEndEditing={save}
          placeholder={input === "decimal" ? "z. B. 2,4" : "z. B. 2,3"}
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
  const set = (patch: Partial<Omit<ModuleState, "code">>) => void actions.setModuleState(module.code, patch);
  const input = gradeInput(module, status);
  const choice = countsInChoice(catalog, module, track);
  const exam = hasExam(catalog, module);
  // A place this track doesn't offer (stored under another track) shows where the module counts now.
  const countsIn = choice?.options.some((o) => o.id === state?.countsIn) ? state?.countsIn : choice?.default;

  const setStatus = (next: ModuleStatus) => {
    if (next !== status) set({ status: next });
  };
  const saveGrade = (grade: number | undefined) => {
    set({ grade });
    if (grade !== undefined) toast({ text: `Note ${input === "decimal" ? freeGrade(grade) : formatGrade(grade)} gesichert.` });
  };

  return (
    <RowGroup>
      <MenuRow<ModuleStatus> title="Status" value={status} onChange={setStatus} options={MODULE_STATUSES.map((s) => ({ key: s, label: MODULE_STATUS_LABEL[s] }))} />
      {input !== "none" ? <GradeField key={`${input}:${state?.grade ?? ""}`} input={input} stored={state?.grade} catalog={catalog} onSave={saveGrade} /> : null}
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
      {mayBeAdditional(catalog, module, track) ? (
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
          value={String(state?.attempt ?? 1) as (typeof ATTEMPTS)[number]}
          onChange={(attempt) => set({ attempt: Number(attempt) })}
          options={ATTEMPTS.map((n) => ({ key: n, label: `${n}. Versuch` }))}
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
