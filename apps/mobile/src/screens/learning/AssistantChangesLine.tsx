import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, keepParts, NoticeLine, useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { assistantLine, touchedCards, touchedPage, undoToast } from "./assistantLine";

/**
 * What a linked assistant changed in the Lernplan and in the cards, atop Heute and the Lernplan for 7 days or until OK: „Von deinem Assistenten (claude.ai): 3 Kapitel abgehakt · Alles verstanden nach 60 %“, then Rückgängig and OK.
 * A page's quiet line (`NoticeLine`). `inset`: on a page whose blocks bring no side padding of their own (the Lernplan), the line
 * takes the page's. `decks`: under Karteikarten, only while a change shown touched cards or decks; `page`: on a page of the
 * student's own, only while one touched it. With a link, the page asks the server
 * for changes when it gets focus and its last word is a minute old (`checkPlanChanges`).
 */
export function AssistantChangesLine({
  inset = false,
  decks = false,
  page,
}: {
  inset?: boolean;
  decks?: boolean;
  page?: string;
}) {
  const { assistantChanges, connector } = useSnapshotSelector(
    (s) => ({ assistantChanges: s.assistantChanges, connector: s.connector }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { ms } = useNow();
  const [busy, setBusy] = useState(false);
  const linked = connector.linked;
  useFocusEffect(useCallback(() => void (linked && actions.connector.checkPlanChanges()), [actions, linked]));
  const line = assistantLine(assistantChanges, ms);
  if (!line || (decks && !touchedCards(assistantChanges, ms))) return null;
  if (page !== undefined && !touchedPage(assistantChanges, page, ms)) return null;
  const undo = () => {
    setBusy(true);
    void actions.connector
      .undoAssistantChanges()
      .then((outcome) => toast({ text: undoToast(outcome) }))
      .finally(() => setBusy(false));
  };
  return (
    <NoticeLine text={line.meta ? keepParts(`${line.title}: ${line.meta}`) : line.title} inset={inset}>
      {line.undoable ? (
        <Button label="Rückgängig" icon="arrow.uturn.backward" variant="quiet" small busy={busy} onPress={undo} />
      ) : null}
      <Button
        label="OK"
        variant="quiet"
        small
        disabled={busy}
        onPress={() => void actions.connector.dismissAssistantChanges()}
      />
    </NoticeLine>
  );
}
