import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type { SentDeckContent, SentDeckRow } from "../../state/connector";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, DenseRow, RowGroup, SheetScreen, SPACE, Txt, useToast } from "../../ui";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { failureText } from "../settings/assistantText";
import { ModuleLine } from "../shared/ModuleLine";
import { noteMeta, noteTitle } from "./cardText";
import {
  BROKEN_TEXT,
  FAILED_TEXT,
  keptLine,
  SAMPLE_NOTES,
  sampleLabel,
  sentDeckAdds,
  sentDeckLine,
  sentDeckModule,
  takenText,
} from "./sentDeckText";
import { goBack } from "../../runtime/navigation";

/**
 * `/ki-stapel?id=…`: a deck an assistant sent, before anything of it is in the app (K10). What it is, from whom and until when it
 * waits, what Übernehmen adds (a new deck, counted in cards as the row and the toast), the lines the assistant's text read with a remark and
 * the first cards; then Übernehmen, which makes it a new deck, or Verwerfen. A deck that didn't open offers Verwerfen only.
 */
export function SentDeckSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const connector = useSnapshotSelector((s) => s.connector);
  const actions = useActions();
  const row = connector.decks.find((deck) => deck.id === id);
  // The sheet asks once for a deck not opened yet; without an answer it says so.
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const opened = row?.opened ?? null;
  useEffect(() => {
    if (!id || opened !== null) return;
    void actions.connector.checkSentDecks().finally(() => setAsked(true));
  }, [actions, id, opened]);

  if (!row) {
    return (
      <SheetScreen title="Kartenstapel" closeLabel="Fertig">
        {busy ? null : <Txt tone="muted">Diesen Stapel gibt es nicht mehr.</Txt>}
      </SheetScreen>
    );
  }
  return (
    <SheetScreen title="Kartenstapel" closeLabel="Abbrechen" gap={SPACE.l}>
      {opened === null || opened === "broken" ? (
        <Unopened row={row} text={opened === "broken" ? BROKEN_TEXT : asked ? failureText("offline", null) : null} />
      ) : (
        <Content row={row} content={opened} />
      )}
      <Actions row={row} loading={opened === null && !asked} busy={busy} setBusy={setBusy} />
    </SheetScreen>
  );
}

function Unopened({ row, text }: { row: SentDeckRow; text: string | null }) {
  const { today } = useNow();
  return (
    <Card>
      {text ? <Txt variant="rowTitle">{text}</Txt> : null}
      <Txt variant="meta" tone="muted">
        {sentDeckLine(row, today)}
      </Txt>
    </Card>
  );
}

function Content({ row, content }: { row: SentDeckRow; content: SentDeckContent }) {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const code = sentDeckModule(content, study.catalog);
  return (
    <>
      <Card label="Vorschau">
        <Txt variant="title500">{content.title}</Txt>
        <ModuleLine code={code} text={code ? moduleLabel(study.catalog, code) : "ohne Modul"} />
        <Txt variant="meta" tone="muted">
          {sentDeckLine(row, today)}
        </Txt>
        <Txt variant="body" style={styles.counts}>
          {sentDeckAdds(content)}
        </Txt>
        {content.lines.map((line) => (
          <Txt key={line.line} variant="meta" tone="warn">
            {keptLine(line)}
          </Txt>
        ))}
      </Card>
      <RowGroup label={sampleLabel(content.notes.length)}>
        {content.notes.slice(0, SAMPLE_NOTES).map((note, at) => (
          <DenseRow key={at} title={noteTitle(note)} meta={noteMeta(note)} />
        ))}
      </RowGroup>
    </>
  );
}

type Busy = "take" | "discard" | null;

function Actions({
  row,
  loading,
  busy,
  setBusy,
}: {
  row: SentDeckRow;
  loading: boolean;
  busy: Busy;
  setBusy: (busy: Busy) => void;
}) {
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const toast = useToast();
  const content = row.opened !== null && row.opened !== "broken" ? row.opened : null;
  // A throw ends the spinner and says so; the sheet stays to try again.
  const failed = (step: keyof typeof FAILED_TEXT) => () => {
    toast({ text: FAILED_TEXT[step] });
    setBusy(null);
  };
  const take = () => {
    if (!content) return;
    setBusy("take");
    void actions.connector.takeSentDeck(row.id, sentDeckModule(content, study.catalog)).then((deckId) => {
      toast({ text: deckId ? takenText(content.cards) : "Dieser Stapel ist nicht mehr da." });
      goBack("/karteikarten");
    }, failed("take"));
  };
  const discard = () =>
    Alert.alert("Stapel verwerfen?", "Er wird sofort gelöscht und kommt nicht in die App.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Verwerfen",
        style: "destructive",
        onPress: () => {
          setBusy("discard");
          void actions.connector.discardSentDeck(row.id).then(() => {
            toast({ text: "Verworfen." });
            goBack("/karteikarten");
          }, failed("discard"));
        },
      },
    ]);
  return (
    <View style={styles.buttons}>
      {row.opened !== "broken" ? (
        <Button
          label="Übernehmen"
          variant="main"
          wide
          busy={busy === "take" || loading}
          disabled={!content || busy !== null}
          onPress={take}
        />
      ) : null}
      <Button
        label="Verwerfen"
        variant="quiet"
        destructive
        wide
        busy={busy === "discard"}
        disabled={busy !== null}
        onPress={discard}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  counts: { marginTop: SPACE.s },
  buttons: { gap: SPACE.s },
});
