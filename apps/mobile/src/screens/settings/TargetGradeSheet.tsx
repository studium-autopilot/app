import { parseDecimalGrade, targetOn } from "@studium-autopilot/core";
import { useState } from "react";
import { useActions, useSnapshotSelector } from "../../state/store";
import { gradeDraft, SheetScreen, targetHint, TextField, typedGrade, useToast } from "../../ui";
import { goBack } from "../../runtime/navigation";
import { targetEdit } from "./targetEdit";

/**
 * Zielnote, from Einstellungen and Studium's grades: a grade on the degree's scale from the best to the pass limit (Punkte for a
 * Nebenfach Rechtswissenschaft on its own), or empty to remove it.
 */
export function TargetGradeSheet() {
  const study = useSnapshotSelector((s) => s.study);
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
      void actions.study.updateProfile({ targetGrade: edit.value });
      toast({
        text: edit.value === undefined ? "Zielnote entfernt." : `Zielnote ${typedGrade(edit.value, scale)} gesichert.`,
      });
    }
    goBack("/einstellungen");
  };
  return (
    <SheetScreen
      title="Zielnote"
      closeLabel="Abbrechen"
      keyboard
      action={{ label: "Sichern", onPress: save, disabled: parsed.kind === "invalid" }}
    >
      <TextField
        value={target}
        onChangeText={setTarget}
        label="Zielnote"
        placeholder={hint.example}
        keyboardType="decimal-pad"
        autoFocus
        problem={parsed.kind === "invalid" ? hint.problem : null}
        hint={`${hint.problem} Leer lassen, um sie zu entfernen.`}
      />
    </SheetScreen>
  );
}
