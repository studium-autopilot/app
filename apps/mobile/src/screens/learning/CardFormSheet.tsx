import { cardFace, clozeNumbers, type NoteKind } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { SheetScreen } from "../../ui/SheetScreen";
import { Segmented } from "../../ui/Segmented";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { CardFaceView } from "./CardFaceView";
import { CardProgress } from "./CardProgress";
import { goBack } from "../../ui/navigation";
import { useAsyncAction } from "../../ui/useAsyncAction";

/** Neue Karte (or editing one): front and back, or a cloze text with {{…}} gaps; a preview of the first card; when editing, its Lernstand. */
export function CardFormSheet() {
  const { deck: deckId, note: noteId } = useLocalSearchParams<{ deck: string; note?: string }>();
  const { learning } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const existing = deckId && noteId ? learning.notes(deckId).find((n) => n.id === noteId) : undefined;
  const [kind, setKind] = useState<NoteKind>(existing?.kind ?? "basic");
  const [front, setFront] = useState(existing?.front ?? "");
  const [back, setBack] = useState(existing?.back ?? "");
  const cloze = kind === "cloze";
  const gaps = cloze ? clozeNumbers(front) : [];
  const problem = cloze && front.trim() && !gaps.length ? "Ein Lückentext braucht mindestens eine Lücke wie {{c1::Antwort}}." : null;
  const ready = front.trim().length > 0 && (cloze ? gaps.length > 0 : back.trim().length > 0);
  const face = ready ? cardFace({ kind, front: front.trim(), back: back.trim() }, cloze ? (gaps[0] ?? 1) : 0) : null;

  const { busy, run, alive } = useAsyncAction<"save" | "remove">();
  const save = async () => {
    if (!ready || !deckId || busy) return;
    const input = { kind, front: front.trim(), back: back.trim() };
    // Once: a second tap before the first answered added the card twice.
    const done = await run("save", () => (existing ? actions.updateNote(existing.id, input) : actions.addNote(deckId, input)));
    if (!done.ran || !alive()) return;
    toast({ text: existing ? "Karte geändert." : "Karte angelegt." });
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
    const done = await run("remove", () => actions.deleteNote(id));
    if (!done.ran || !alive()) return;
    toast({ text: "Karte gelöscht.", action: { label: "Rückgängig", onPress: () => void actions.restoreNote(id) } });
    goBack("/karteikarten");
  };

  return (
    <SheetScreen title={existing ? "Karte bearbeiten" : "Neue Karte"} closeLabel="Abbrechen" keyboard gap={SPACE.l}>
      <Segmented<NoteKind>
        value={kind}
        onChange={setKind}
        options={[
          { key: "basic", label: "Frage · Antwort" },
          { key: "reversed", label: "Beidseitig" },
          { key: "cloze", label: "Lückentext" },
        ]}
      />
      <TextField label={cloze ? "Text" : "Vorderseite"} value={front} onChangeText={setFront} multiline lines={3} placeholder={cloze ? "Die Bilanz zeigt die {{c1::Vermögenslage}}." : "Frage"} problem={problem} autoFocus={!existing} />
      <TextField label={cloze ? "Zusatz" : "Rückseite"} value={back} onChangeText={setBack} multiline lines={3} placeholder={cloze ? "optional" : "Antwort"} />
      {face ? (
        <Card label="Vorschau">
          <CardFaceView face={face} revealed size="small" />
        </Card>
      ) : null}
      {existing ? <CardProgress cards={learning.noteCards(existing.id)} kind={existing.kind} /> : null}
      <View style={styles.buttons}>
        <Button label={existing ? "Änderungen sichern" : "Karte sichern"} variant="main" busy={busy === "save"} disabled={!ready || busy !== null} onPress={() => void save()} />
        {existing ? <Button label="Löschen" variant="quiet" destructive icon="trash" onPress={() => void remove()} /> : null}
      </View>
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  // Wraps: at large text sizes "Änderungen sichern" and "Löschen" don't fit side by side.
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, alignItems: "center" },
});
