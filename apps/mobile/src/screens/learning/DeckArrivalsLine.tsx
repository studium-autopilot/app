import { useState } from "react";
import { Alert } from "react-native";
import type { ArrivalsQuestion } from "../../state/deckArrivals";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, keepParts, NoticeLine, useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { arrivalUndoQuestion, arrivalUndoToast, deckArrivalLine } from "./deckArrivalLine";

/**
 * Decks an assistant sent that came in on their own, atop Karteikarten for 7 days or until OK:
 * „Von deinem Assistenten (claude.ai): neuer Stapel „Vokabeln“ · 62 Karten“, then Rückgängig, which removes the deck, and OK, which
 * keeps it. With a deck the student learnt with or changed, Rückgängig asks first, as Löschen in a deck's menu does. The deck itself is already in the list below, as any other.
 */
export function DeckArrivalsLine() {
  const { deckArrivals, learning } = useSnapshotSelector(
    (s) => ({ deckArrivals: s.deckArrivals, learning: s.learning }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { ms } = useNow();
  const [busy, setBusy] = useState(false);
  const line = deckArrivalLine(deckArrivals, ms, new Set(learning.decks.map((row) => row.deck.id)));
  if (!line) return null;
  const undo = (agreed?: ArrivalsQuestion) => {
    setBusy(true);
    void actions.connector
      .undoDeckArrivals(agreed)
      .then((outcome) => {
        if (outcome.kind === "done") return toast({ text: arrivalUndoToast(outcome.removed) });
        const { title, message } = arrivalUndoQuestion(outcome.question);
        Alert.alert(title, message, [
          { text: "Abbrechen", style: "cancel" },
          { text: "Stapel löschen", style: "destructive", onPress: () => undo(outcome.question) },
        ]);
      })
      .finally(() => setBusy(false));
  };
  return (
    <NoticeLine text={line.meta ? keepParts(`${line.title}: ${line.meta}`) : line.title}>
      {line.undoable ? (
        <Button
          label="Rückgängig"
          icon="arrow.uturn.backward"
          variant="quiet"
          small
          busy={busy}
          onPress={() => undo()}
        />
      ) : null}
      <Button
        label="OK"
        variant="quiet"
        small
        disabled={busy}
        onPress={() => void actions.connector.dismissDeckArrivals()}
      />
    </NoticeLine>
  );
}
