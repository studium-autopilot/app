import { cardFace, clozeNumbers, questionKey, type NoteKind } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, Segmented, SheetScreen, SPACE, TextField, useToast } from "../../ui";
import { CardFaceView } from "./CardFaceView";
import { CardPlace } from "./CardPlace";
import { CardProgress } from "./CardProgress";
import { goBack } from "../../runtime/navigation";
import { cardToEdit, editedCard, shownFront, storedFront } from "./cardInput";
import type { NoteInput } from "../../state/learning";
import { useAsyncAction } from "../../runtime/useAsyncAction";

const FORMULA_HINT = "Formeln stehen zwischen Dollarzeichen: $\\bar{x} = \\frac{1}{n}$";
const noteInput = ({ kind, front, back, chapter = null }: NoteInput): NoteInput => ({
  kind,
  front: front.trim(),
  back: back.trim(),
  chapter,
});
const GAP_HINT = "Setz {{ und }} um jedes Wort, das fehlen soll.";

/**
 * Neue Karte (or editing one): front and back, or a cloze text with {{…}} gaps (`gapText.ts`); a preview of the first card,
 * formulas drawn; its chapter and, when editing, its deck (`CardPlace.tsx`) and Lernstand. A question the deck already asks is
 * said, not refused.
 */
export function CardFormSheet() {
  const { deck: deckId, note: noteId } = useLocalSearchParams<{ deck: string; note?: string }>();
  const learning = useSnapshotSelector((s) => s.learning);
  const actions = useActions();
  const toast = useToast();
  const existing = deckId && noteId ? cardToEdit(learning, deckId, noteId) : undefined;
  const [opened] = useState(existing);
  const [kind, setKind] = useState<NoteKind>(existing?.kind ?? "basic");
  const [front, setFront] = useState(() => shownFront(existing));
  const [back, setBack] = useState(existing?.back ?? "");
  const [chapter, setChapter] = useState<string | null>(existing?.chapter ?? null);
  /** The deck the student chose; until then the card stays where it is, also when another device moves it meanwhile. */
  const [chosen, setChosen] = useState<string | null>(null);
  const place = chosen ?? existing?.deckId ?? deckId ?? "";
  const cloze = kind === "cloze";
  const stored = storedFront(kind, front, opened);
  const gaps = cloze ? clozeNumbers(stored) : [];
  const ready = front.trim().length > 0 && (cloze ? gaps.length > 0 : back.trim().length > 0);
  const face = ready ? cardFace({ kind, front: stored.trim(), back: back.trim() }, cloze ? (gaps[0] ?? 1) : 0) : null;

  const others = useMemo(
    () => new Set((place ? learning.notes(place) : []).filter((n) => n.id !== noteId).map((n) => questionKey(n.front))),
    [learning, place, noteId],
  );
  const twice = front.trim() !== "" && others.has(questionKey(stored)) ? "Diese Frage gibt es im Stapel schon." : null;

  const { busy, run, alive } = useAsyncAction<"save" | "remove">();
  const save = async () => {
    if (!ready || !deckId || busy) return;
    const typed = noteInput({ kind, front: stored, back, chapter });
    // Another device may have changed the card since the form opened: what the student left alone stays as it is now.
    const edit = opened ? editedCard(typed, noteInput(opened)) : typed;
    // Once: a second tap before the first answered added the card twice.
    const done = await run("save", async () => {
      if (existing) return actions.learning.updateNote(existing.id, edit, chosen ?? undefined);
      await actions.learning.addNote(deckId, typed);
      return "saved" as const;
    });
    if (!done.ran || !alive()) return;
    // The other device deleted the deck chosen here meanwhile: nothing was saved, the text stays for another deck.
    if (done.value === "noDeck") {
      setChosen(null);
      toast({ text: "Den gewählten Stapel gibt es nicht mehr. Wähl einen anderen." });
      return;
    }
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
        hint={twice ?? (cloze ? GAP_HINT : undefined)}
        autoFocus={!existing}
      />
      <TextField
        label={cloze ? "Zusatz" : "Rückseite"}
        value={back}
        onChangeText={setBack}
        multiline
        lines={3}
        placeholder={cloze ? "optional" : "Antwort"}
        hint={FORMULA_HINT}
      />
      {face ? (
        <Card label="Vorschau">
          <CardFaceView face={face} revealed size="small" />
        </Card>
      ) : null}
      <CardPlace deckId={place} chapter={chapter} onChapter={setChapter} onDeck={existing ? setChosen : undefined} />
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
