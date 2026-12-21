import { useEffect, useState } from "react";
import type { ObsidianFile, ObsidianImportPreview } from "../../state/learning";
import { useActions } from "../../state/store";
import { pickTexts } from "../../platform/pickText";
import { obsidianCounts, obsidianFiles, skippedEntries } from "./importText";
import { Button, Card, count, SheetScreen, SPACE, Txt, useToast } from "../../ui";
import { goBack } from "../../runtime/navigation";
import { useAsyncAction } from "../../runtime/useAsyncAction";

/**
 * Aus Obsidian übernehmen: the decks of the vault's folder "Karteikarten" and the learning progress in
 * "System/Daten/Karteikarten", picked in the Files app (one or two rounds), then a preview and one "Übernehmen".
 */
export function ObsidianImportSheet() {
  const actions = useActions();
  const toast = useToast();
  const [files, setFiles] = useState<readonly ObsidianFile[]>([]);
  const [preview, setPreview] = useState<ObsidianImportPreview | null>(null);
  const { busy: running, run, alive } = useAsyncAction();
  const busy = running !== null;

  useEffect(() => {
    if (!files.length) return;
    let live = true;
    void actions.learning.previewObsidianImport(files).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [actions, files]);

  const pick = async () => {
    try {
      const picked = await pickTexts();
      const known = new Set(files.map((f) => f.name));
      setFiles([...files, ...picked.filter((f) => !known.has(f.name) && /\.(md|jsonl)$/i.test(f.name))]);
    } catch {
      toast({ text: "Die Dateien ließen sich nicht lesen." });
    }
  };
  const apply = async () => {
    if (!preview) return;
    // Once: a second tap while it runs would import the cards twice.
    const done = await run("run", () => preview.apply()).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    if (!done) return toast({ text: "Das ließ sich nicht übernehmen. Versuch es noch einmal." });
    toast({ text: `${count(preview.decks, "Stapel", "Stapel")} übernommen.` });
    goBack("/karteikarten");
  };
  const decks = files.filter((f) => /\.md$/i.test(f.name)).length;
  const logs = files.length - decks;
  const skipped = preview ? preview.skipped.withoutId + preview.skipped.unreadable : 0;

  return (
    <SheetScreen title="Aus Obsidian übernehmen" closeLabel="Abbrechen" gap={SPACE.l}>
      <Txt tone="muted">
        Wähle in deinem Obsidian-Tresor die Stapel im Ordner „Karteikarten“ und deinen Lernstand in
        „System/Daten/Karteikarten“.
      </Txt>
      <Button label={files.length ? "Weitere Dateien" : "Dateien wählen"} icon="folder" onPress={() => void pick()} />
      {files.length ? (
        <Txt variant="meta" tone="muted">
          {obsidianFiles(decks, logs)}
        </Txt>
      ) : null}
      {preview ? (
        <Card label="Vorschau">
          <Txt variant="rowTitle" tabular>
            {obsidianCounts(preview)}
          </Txt>
          <Txt
            variant="meta"
            tone="muted"
            tabular
          >{`${count(preview.ratings, "Bewertung", "Bewertungen")} aus deinem Lernstand`}</Txt>
          {skipped ? (
            <Txt variant="meta" tone="warn">
              {skippedEntries(skipped)}
            </Txt>
          ) : null}
          {preview.skipped.textWarnings ? (
            <Txt
              variant="meta"
              tone="muted"
            >{`${count(preview.skipped.textWarnings, "Textstelle ergibt", "Textstellen ergeben")} keine Karte.`}</Txt>
          ) : null}
        </Card>
      ) : null}
      <Button
        label="Übernehmen"
        variant="main"
        wide
        busy={busy}
        disabled={!preview || preview.decks + preview.ratings === 0}
        onPress={() => void apply()}
      />
    </SheetScreen>
  );
}
