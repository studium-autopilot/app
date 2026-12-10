import { parseDecimalGrade } from "@studium-autopilot/core";
import { useState } from "react";
import { useActions, useSnapshot } from "../../state/store";
import { freeGrade } from "../../ui/format";
import { SheetScreen } from "../../ui/SheetScreen";
import { TextField } from "../../ui/TextField";
import { useToast } from "../../ui/Toast";
import { goBack } from "../../ui/navigation";

/** Zielnote, from Einstellungen and Studium's grades: a grade from the best to the pass limit, or empty to remove it. */
export function TargetGradeSheet() {
  const { study } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const stored = study.profile.targetGrade;
  const [target, setTarget] = useState(stored !== undefined ? freeGrade(stored) : "");
  const parsed = parseDecimalGrade(target, study.catalog.grades);
  const save = () => {
    if (parsed.kind === "invalid") return;
    const value = parsed.kind === "grade" ? parsed.value : undefined;
    if (value !== stored) {
      void actions.updateProfile({ targetGrade: value });
      toast({ text: value === undefined ? "Zielnote entfernt." : `Zielnote ${freeGrade(value)} gesichert.` });
    }
    goBack("/einstellungen");
  };
  return (
    <SheetScreen title="Zielnote" closeLabel="Abbrechen" keyboard action={{ label: "Sichern", onPress: save, disabled: parsed.kind === "invalid" }}>
      <TextField value={target} onChangeText={setTarget} accessibilityLabel="Zielnote" placeholder="z. B. 2,0" keyboardType="decimal-pad" autoFocus problem={parsed.kind === "invalid" ? "Eine Note von 1,0 bis 4,0." : null} />
    </SheetScreen>
  );
}
