import { cardFace, clozeNumbers, type NoteKind } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, Segmented, SheetScreen, SPACE, TextField, useToast } from "../../ui";
import { CardFaceView } from "./CardFaceView";
import { CardProgress } from "./CardProgress";
import { numberGaps, plainGaps } from "./gapText";
import { goBack } from "../../runtime/navigation";
import { onlyEdited } from "../../runtime/formEdit";
import type { NoteInput } from "../../state/learning";
import { useAsyncAction } from "../../runtime/useAsyncAction";

const noteInput = ({ kind, front, back }: NoteInput): NoteInput => ({ kind, front, back });
const GAP_HINT = "Setz {{ und }} um jedes Wort, das fehlen soll.";

/** Neue Karte (or editing one): front and back, or a cloze text with {{…}} gaps (`gapText.ts`); a preview of the first card; when editing, its Lernstand. */
export function CardFormSheet() {
  const { deck: deckId, note: noteId } = useLocalSearchParams<{ deck: string; note?: string }>();
  const learning = useSnapshotSelector((s) => s.learning);
  const actions = useActions();
  const toast = useToast();
  const existing = deckId && noteId ? learning.notes(deckId).find((n) => n.id === noteId) : undefined;
  const [opened] = useState(existing);
  const [kind, setKind] = useState<NoteKind>(existing?.kind ?? "basic");
  const before = existing?.kind === "cloze" ? existing.front : "";
  const [shown] = useState(() => (before ? plainGaps(before) : (existing?.front ?? "")));
  const [front, setFront] = useState(shown);
  const [back, setBack] = useState(existing?.back ?? "");
  const cloze = kind === "cloze";
  // What is stored; a text left as it was stays as it was, unless the card becomes one of another kind.
  const stored =
    existing && front === shown && kind === existing.kind ? existing.front : cloze ? numberGaps(front, before) : front;
  const gaps = cloze ? clozeNumbers(stored) : [];
  const ready = front.trim().length > 0 && (cloze ? gaps.length > 0 : back.trim().length > 0);
  const face = ready ? cardFace({ kind, front: stored.trim(), back: back.trim() }, cloze ? (gaps[0] ?? 1) : 0) : null;

  const { busy, run, alive } = useAsyncAction<"save" | "remove">();
  const save = async () => {
    if (!ready || !deckId || busy) return;
    const typed = { kind, front: stored.trim(), back: back.trim() };
    // Another device may have changed the card since the form opened: what the student left alone stays as it is now.
    const input =
      opened && existing
        ? onlyEdited(typed, noteInput(opened), noteInput(existing), [["kind", "front", "back"]])
        : typed;
    // Once: a second tap before the first answered added the card twice.
    const done = await run("save", () =>
      existing ? actions.learning.updateNote(existing.id, input) : actions.learning.addNote(deckId, input),
    );
    if (!done.ran || !alive()) return;
    toast({ text: existing ? "Karte gesichert." : "Karte hinzugefügt." });
    if (existing) goBack("/karteikarten");
    else {
      setFront("");
      setBack("");
    }
  };
  // At once; the toast's "Rückgängig" brings the card back with its Lernstand.
  const remove = async () => {
    if (!existing || busy) return;
    const id = existing.id;
    const done = await run("remove", () => actions.learning.deleteNote(id));
    if (!done.ran || !alive()) return;
    toast({
      text: "Karte gelöscht.",
      action: { label: "Rückgängig", onPress: () => void actions.learning.restoreNote(id) },
    });
    goBack("/karteikarten");
  };

  return (
    <SheetScreen
      title={existing ? "Karte bearbeiten" : "Neue Karte"}
      closeLabel="Abbrechen"
      // In the bar as a new Termin's, always visible; the toast says the button's verb.
      action={{
        label: existing ? "Sichern" : "Hinzufügen",
        onPress: () => void save(),
        disabled: !ready || busy !== null,
      }}
      keyboard
      gap={SPACE.l}
    >
      <Segmented<NoteKind>
        value={kind}
        onChange={setKind}
        options={[
          { key: "basic", label: "Frage · Antwort" },
          { key: "reversed", label: "Beidseitig" },
          { key: "cloze", label: "Lückentext" },
        ]}
      />
      <TextField
        label={cloze ? "Text" : "Vorderseite"}
        value={front}
        onChangeText={setFront}
        multiline
        lines={3}
        placeholder={cloze ? "Die Bilanz zeigt die {{Vermögenslage}}." : "Frage"}
        problem={cloze && front.trim() && !gaps.length ? GAP_HINT : null}
        hint={cloze ? GAP_HINT : undefined}
        autoFocus={!existing}
      />
      <TextField
        label={cloze ? "Zusatz" : "Rückseite"}
        value={back}
        onChangeText={setBack}
        multiline
        lines={3}
        placeholder={cloze ? "optional" : "Antwort"}
      />
      {face ? (
        <Card label="Vorschau">
          <CardFaceView face={face} revealed size="small" />
        </Card>
      ) : null}
      {existing ? <CardProgress cards={learning.noteCards(existing.id)} note={existing} /> : null}
      {existing ? (
        <View style={styles.buttons}>
          <Button label="Löschen" variant="quiet" destructive icon="trash" onPress={() => void remove()} />
        </View>
      ) : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row" },
});
