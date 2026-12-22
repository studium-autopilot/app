import { useState } from "react";
import { useActions, useSnapshotSelector } from "../../state/store";
import { SheetScreen, TextField, useToast } from "../../ui";
import { goBack } from "../../runtime/navigation";

/** Vorname, from Einstellungen: for Heute's greeting; empty removes it. Stays on this device. */
export function FirstNameSheet() {
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const toast = useToast();
  const stored = study.profile.firstName;
  const [name, setName] = useState(stored ?? "");
  const save = () => {
    const value = name.trim() || undefined;
    if (value !== stored) {
      void actions.study.updateProfile({ firstName: value });
      toast({ text: value === undefined ? "Vorname entfernt." : "Vorname gesichert." });
    }
    goBack("/einstellungen");
  };
  return (
    <SheetScreen title="Vorname" closeLabel="Abbrechen" keyboard action={{ label: "Sichern", onPress: save }}>
      <TextField
        value={name}
        onChangeText={setName}
        accessibilityLabel="Vorname"
        placeholder="z. B. Lena"
        autoFocus
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="done"
        onSubmitEditing={save}
      />
    </SheetScreen>
  );
}
