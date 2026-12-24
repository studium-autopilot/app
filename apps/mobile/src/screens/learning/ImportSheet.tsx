import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { ImportPreview } from "../../state/learning";
import { useActions } from "../../state/store";
import { pickText } from "../../platform/pickText";
import { Button, Card, IMPORT_WARNING_TEXT, SheetScreen, SPACE, TextField, Txt, useToast } from "../../ui";
import { importCounts, moreWarnings } from "./importText";
import { ObsidianImportSheet } from "./ObsidianImportSheet";
import { goBack } from "../../runtime/navigation";
import { useAsyncAction } from "../../runtime/useAsyncAction";

/** `/import`: into one deck (`deck`), or the decks and learning progress of an Obsidian vault (`obsidian=1`). */
export function ImportSheet() {
  const { deck: deckId, obsidian } = useLocalSearchParams<{ deck?: string; obsidian?: string }>();
  return obsidian === "1" ? <ObsidianImportSheet /> : <DeckImportSheet deckId={deckId} />;
}

/** Importieren: paste or pick a file (Q :: A, ::: blocks, cloze, Anki/Quizlet TSV); a preview with warnings before saving. */
function DeckImportSheet({ deckId }: { deckId: string | undefined }) {
  const actions = useActions();
  const toast = useToast();
  const [text, setText] = useState("");
  const [source, setSource] = useState<string | null>(null);
  // With the text it was read from: an edit makes it stale until the next preview arrives.
  const [shown, setShown] = useState<{ text: string; preview: ImportPreview } | null>(null);
  const preview = shown?.preview ?? null;
  const current = shown && shown.text === text ? shown.preview : null;
  const { busy: running, run, alive } = useAsyncAction();
  const busy = running !== null;

  useEffect(() => {
    if (!deckId || !text.trim()) {
      setShown(null);
      return;
    }
    let live = true;
    const id = setTimeout(() => {
      void actions.learning.previewImport(deckId, text).then((p) => live && setShown({ text, preview: p }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [actions, deckId, text]);

  const pick = async () => {
    try {
      const file = await pickText();
      if (!file) return;
      setSource(file.name);
      setText(file.text);
    } catch {
      toast({ text: "Die Datei ließ sich nicht lesen." });
    }
  };
  const apply = async () => {
    if (!current) return;
    // Once: a second tap while it runs would import the cards twice.
    const done = await run("run", () => current.apply()).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    if (!done) return toast({ text: "Das ließ sich nicht übernehmen. Versuch es noch einmal." });
    toast({ text: `${current.added} neu, ${current.updated} aktualisiert.` });
    goBack("/karteikarten");
  };
  const nothing = current && current.added + current.updated === 0;

  return (
    <SheetScreen
      title="Importieren"
      closeLabel="Abbrechen"
      // In the bar as every form's commit, visible above the keyboard and a long text.
      action={{
        label: busy ? "Wird übernommen …" : "Übernehmen",
        onPress: () => void apply(),
        disabled: !current || !!nothing || busy,
      }}
      keyboard
      gap={SPACE.l}
    >
      <View style={styles.row}>
        <Button label="Aus Dateien" icon="folder" onPress={() => void pick()} />
        {source ? (
          // The whole file name, wrapping beside the button: never cut.
          <Txt variant="meta" tone="muted" style={styles.flex}>
            {source}
          </Txt>
        ) : null}
      </View>
      <Txt variant="meta" tone="muted">
        Textdatei (.txt, .md, .tsv), auch als Export aus Anki oder Quizlet. Anki-Pakete (.apkg) gehen nicht.
      </Txt>
      <TextField
        label="Text"
        value={text}
        onChangeText={(t) => {
          setText(t);
          setSource(null);
        }}
        multiline
        lines={8}
        placeholder={"Frage :: Antwort\nBegriff ::: Erklärung\n\nDie {{c1::Lücke}} im Satz."}
        hint="Je Zeile eine Karte, zwischen Frage und Antwort steht ::. Mit ::: fragt die App auch andersherum. Ein Lückentext steht zwischen Leerzeilen, mit {{c1:: vor dem fehlenden Wort und }} dahinter."
        autoCapitalize="none"
        autoCorrect={false}
      />
      {preview ? (
        <Card label="Vorschau">
          <Txt variant="rowTitle" tabular>
            {importCounts(preview)}
          </Txt>
          {preview.warnings.slice(0, 12).map((w, i) => (
            <Txt
              key={i}
              variant="meta"
              tone="warn"
            >{`Zeile ${w.line}: ${IMPORT_WARNING_TEXT[w.reason] ?? w.reason}`}</Txt>
          ))}
          {preview.warnings.length > 12 ? (
            <Txt variant="meta" tone="muted">
              {moreWarnings(preview.warnings.length - 12)}
            </Txt>
          ) : null}
        </Card>
      ) : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  flex: { flex: 1 },
});
