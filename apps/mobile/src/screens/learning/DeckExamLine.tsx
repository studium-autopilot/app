import { View } from "react-native";
import type { DeckRow } from "../../state/learning";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, SPACE, Txt, useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { deckExamText } from "./deckExamText";

/**
 * The exam of the deck's module under the deck's buttons. Once it is over the student may want to rest the cards: offered here,
 * never done by the app, since some learn on for a resit or for the next module.
 */
export function DeckExamLine({ row }: { row: DeckRow }) {
  const perDay = useSnapshotSelector(({ learning: { options: o } }) => Math.min(o.newPerModule, o.newTotal));
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const { deck, exam } = row;
  if (!exam || deck.paused) return null;
  const pause = async () => {
    await actions.learning.updateDeck(deck.id, { paused: true });
    toast({
      text: "Stapel pausiert.",
      action: { label: "Rückgängig", onPress: () => void actions.learning.updateDeck(deck.id, { paused: false }) },
    });
  };
  return (
    <View style={{ gap: SPACE.s, alignItems: "flex-start" }}>
      <Txt variant="meta" tone="muted">
        {deckExamText(exam, perDay, today)}
        {exam.over ? " Brauchst du die Karten nicht mehr, pausier den Stapel; dein Lernstand bleibt." : ""}
      </Txt>
      {exam.over ? <Button label="Pausieren" icon="pause" onPress={() => void pause()} /> : null}
    </View>
  );
}
