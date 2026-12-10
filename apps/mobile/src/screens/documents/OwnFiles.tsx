/**
 * "Eigene Dateien" of a module (feature 13, Philip 12.11.): what is in the module's folder that didn't come from ILIAS, put
 * there here or in the Files app, and "Datei hinzufügen" (in the module page's ⋯ menu) for a mail attachment saved to Files, a
 * scan or an old exam from the Fachschaft, as Obsidian's "Unterlagen hinzufügen" was. The module page has them as one row
 * (`OwnFilesRow`), their page lists them (`OwnFilesScreen`).
 */
import type { ModuleCode } from "@studium-autopilot/core";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { OwnFileRow } from "../../state/documents";
import { useActions } from "../../state/store";
import { Button } from "../../ui/Button";
import { DenseRow } from "../../ui/DenseRow";
import { count } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { pickUploads } from "../../ui/pickFiles";
import { useToast } from "../../ui/Toast";
import { useTheme } from "../../ui/useTheme";
import { addedText } from "./ownFilesText";

/**
 * The module's own files, asked again when `watch` changes (the module's ILIAS files or where the files live), when the page
 * comes back into view, when the app comes back to the foreground (the Files app may have added or taken some) and on `reload`.
 */
export function useOwnFiles(code: ModuleCode, watch: string): { files: OwnFileRow[]; reload: () => void } {
  const actions = useActions();
  // Kept with their module, so another module's page never shows them while its own are asked for.
  const [found, setFound] = useState<{ code: ModuleCode; files: OwnFileRow[] }>({ code, files: [] });
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    void actions.ownFiles(code).then(
      (files) => {
        if (live) setFound({ code, files });
      },
      () => {
        if (live) setFound({ code, files: [] });
      },
    );
    return () => {
      live = false;
    };
  }, [actions, code, watch, round]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    return () => subscription.remove();
  }, [reload]);
  // Back from the own files' page, where "+" may have added some: the module page's row counts them.
  useFocusEffect(reload);
  return { files: found.code === code ? found.files : [], reload };
}

/** "Datei hinzufügen": a mail attachment saved to Files, a scan, an old exam, copied into the module's folder. */
export function useAddOwnFiles(code: ModuleCode, onAdded: () => void): () => Promise<void> {
  const actions = useActions();
  const toast = useToast();
  return async () => {
    try {
      const picked = await pickUploads();
      if (!picked.length) return;
      // A running refresh goes first, which can take a while.
      toast({ text: "Wird hinzugefügt …" });
      toast({ text: addedText(await actions.addOwnFiles(code, picked)) });
    } catch {
      toast({ text: "Die Dateien ließen sich nicht hinzufügen." });
    }
    onAdded();
  };
}

/** "Hinzufügen" with "+", where a page has no files yet: under its empty state. */
export function AddFileButton({ onPress }: { onPress: () => void }) {
  return <Button label="Hinzufügen" icon="plus" variant="quiet" small onPress={onPress} accessibilityLabel="Datei hinzufügen" />;
}

/**
 * The own files on the module page: one row with how many, which opens their page (`OwnFilesScreen`; module page declutter,
 * 30.11.: sixty rows of them took three of the page's five iPad screens). Nothing while there are none.
 */
export function OwnFilesRow({ code, files, roomy = true }: { code: ModuleCode; files: number; roomy?: boolean }) {
  const { colors } = useTheme();
  if (!files) return null;
  return (
    <DenseRow
      roomy={roomy}
      inline
      lightTitle
      leading={<Icon name="person.crop.circle" size={16} color={colors.muted} />}
      title="Eigene Dateien"
      meta={count(files, "Datei", "Dateien")}
      end={{ kind: "chevron" }}
      onPress={() => router.push({ pathname: "/unterlagen/eigene/[code]", params: { code } })}
    />
  );
}
