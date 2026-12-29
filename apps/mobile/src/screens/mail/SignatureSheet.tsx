import { useEffect, useState } from "react";
import { useActions } from "../../state/store";
import { Button, Sheet, TextField, Txt, useToast } from "../../ui";

/** The Keychain is no place for long texts, and nobody reads a long signature. */
const MAX_CHARS = 500;

/** The lines under the student's new mails, kept on this device beside the sending address. */
export function SignatureSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const actions = useActions();
  const toast = useToast();
  const [saved, setSaved] = useState("");
  /** Null until it was read: an empty field would say there is none. */
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    let current = true;
    // Opened again, the field waits for what is stored: what is typed before that came would be replaced by it.
    setText(null);
    void actions.mail.mailSignature().then((signature) => {
      if (!current) return;
      setSaved(signature ?? "");
      setText(signature ?? "");
    });
    return () => {
      current = false;
    };
  }, [actions, visible]);
  const next = (text ?? "").trim();
  const save = async () => {
    await actions.mail.setMailSignature(next);
    toast({ text: next ? "Signatur gesichert." : "Signatur entfernt." });
    onClose();
  };
  return (
    <Sheet visible={visible} title="Signatur" closeLabel="Abbrechen" onClose={onClose}>
      <Txt variant="meta" tone="muted">
        Steht unter jeder neuen Mail, die du auf diesem Gerät schreibst. Du kannst sie dort noch ändern.
      </Txt>
      {text === null ? null : (
        <TextField
          value={text}
          onChangeText={setText}
          multiline
          lines={5}
          maxLength={MAX_CHARS}
          placeholder={"Viele Grüße\nVorname Nachname"}
          accessibilityLabel="Signatur"
        />
      )}
      <Button label="Sichern" variant="main" disabled={text === null || next === saved} onPress={() => void save()} />
    </Sheet>
  );
}
