import { parseDecimalGrade, targetOn } from "@studium-autopilot/core";
import { useState } from "react";
import { useActions, useSnapshot } from "../../state/store";
import { gradeDraft, targetHint, typedGrade } from "../../ui/gradeText";
import { SheetScreen } from "../../ui/SheetScreen";
import { TextField } from "../../ui/TextField";
import { useToast } from "../../ui/Toast";
import { goBack } from "../../ui/navigation";
import { targetEdit } from "./targetEdit";

/**
 * Zielnote, from Einstellungen and Studium's grades: a grade on the degree's scale from the best to the pass limit (Punkte for a
 * Nebenfach Rechtswissenschaft on its own), or empty to remove it.
 */
export function TargetGradeSheet() {
  const { study } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const scale = study.catalog.grades;
  const stored = targetOn(scale, study.profile.targetGrade);
  const [target, setTarget] = useState(stored !== undefined ? gradeDraft(stored, scale) : "");
  const parsed = parseDecimalGrade(target, scale);
  const hint = targetHint(scale);
  const save = () => {
    if (parsed.kind === "invalid") return;
    const edit = targetEdit(stored, parsed);
    if (edit) {
      void actions.updateProfile({ targetGrade: edit.value });
      toast({ text: edit.value === undefined ? "Zielnote entfernt." : `Zielnote ${typedGrade(edit.value, scale)} gesichert.` });
    }
    goBack("/einstellungen");
  };
  return (
    <SheetScreen title="Zielnote" closeLabel="Abbrechen" keyboard action={{ label: "Sichern", onPress: save, disabled: parsed.kind === "invalid" }}>
      <TextField value={target} onChangeText={setTarget} accessibilityLabel="Zielnote" placeholder={hint.example} keyboardType="decimal-pad" autoFocus problem={parsed.kind === "invalid" ? hint.problem : null} />
    </SheetScreen>
  );
}
