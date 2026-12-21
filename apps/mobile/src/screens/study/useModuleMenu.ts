import type { ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Linking } from "react-native";
import { useActions, useSnapshotReader } from "../../state/store";
import { showActionSheet } from "../../ui";
import { count, joinParts } from "../../ui/text";
import { useAddOwnFiles } from "../documents/OwnFiles";
import { refreshFact } from "../documents/refreshFact";
import { useNow } from "../model/useNow";
import { MODULE_MENU_LABEL, moduleMenu, type ModuleMenuChoice } from "./moduleMenu";
import { almaPage } from "./studyModel";

/**
 * The module page's ⋯ menu (module page declutter, 30.11.): the actions a student needs now and then, off the page. "Auswählen"
 * held the title line's end, "Aktualisieren" and "Hinzufügen" stood before the first file, and on a phone the three took two
 * lines; the status was a framed control beside the exam, changed twice a semester, and "In Alma öffnen" a row of "Zum Modul"
 * (round 2). The sheet says how many Unterlagen the course holds and how fresh they are ("20 Unterlagen · Aktualisiert 14:32")
 * over its choices. Returns what opens it.
 */
export function useModuleMenu({
  code,
  iliasUrl,
  fileCount,
  selectable,
  onSelect,
  onAdded,
}: {
  code: ModuleCode;
  iliasUrl: string | null;
  /** How many Unterlagen the module's course holds in ILIAS; the sheet says it. */
  fileCount: number;
  /** The module's own page lists files to select. */
  selectable: boolean;
  onSelect: () => void;
  onAdded: () => void;
}): () => void {
  const read = useSnapshotReader();
  const actions = useActions();
  const { today } = useNow();
  const add = useAddOwnFiles(code, onAdded);
  return () => {
    const { connections, timetable } = read();
    const alma = almaPage(timetable, code);
    const choices = moduleMenu({ files: selectable, ilias: iliasUrl !== null, alma: alma !== null });
    const run: Readonly<Record<ModuleMenuChoice, () => void>> = {
      select: onSelect,
      add: () => void add(),
      refresh: () => void actions.account.refresh("documents"),
      status: () => router.push({ pathname: "/modulstatus", params: { code } }),
      ilias: () => (iliasUrl ? void Linking.openURL(iliasUrl) : undefined),
      alma: () => (alma ? void Linking.openURL(alma) : undefined),
    };
    showActionSheet(
      {
        options: [...choices.map((choice) => MODULE_MENU_LABEL[choice]), "Abbrechen"],
        cancelButtonIndex: choices.length,
        message: joinParts(
          fileCount ? count(fileCount, "Unterlage", "Unterlagen") : null,
          refreshFact(connections, today),
        ),
      },
      (index) => {
        const choice = choices[index];
        if (choice) run[choice]();
      },
    );
  };
}
