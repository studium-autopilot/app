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
  // What the sheet showed when it opened. A programme or Zielnote synced in while it is open (a Zielnote hidden by the other scale
  // coming back) must not turn an untouched save into a write: the save compares with this, not with the live value.
  const [shown] = useState(() => targetOn(scale, study.profile.targetGrade));
  const [target, setTarget] = useState(shown !== undefined ? gradeDraft(shown, scale) : "");
  const parsed = parseDecimalGrade(target, scale);
  const hint = targetHint(scale);
  const save = () => {
    if (parsed.kind === "invalid") return;
    const edit = targetEdit(shown, parsed);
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
