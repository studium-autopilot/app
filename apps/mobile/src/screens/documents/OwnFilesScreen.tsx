import type { ModuleCode } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import type { OwnFileRow } from "../../state/documents";
import { useSnapshot } from "../../state/store";
import { showActionSheet } from "../../ui/actionSheet";
import { Columns } from "../../ui/Columns";
import { DenseRow } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { ModuleLine } from "../shared/ModuleLine";
import { useTwoColumns } from "./FolderList";
import { fileSymbol } from "./folderText";
import { useAddOwnFiles, useOwnFiles } from "./OwnFiles";
import { ownFileGroups, ownFileName, ownFilesModule, ownFileType } from "./ownFilesText";
import { useOwnFileActions } from "./useOwnFileActions";

/**
 * A module's own files on their own page (`/unterlagen/eigene/<code>`, from the module page's row "Eigene Dateien"; module page
 * declutter, 30.11.): what lies in the module's folder that didn't come from ILIAS, by where it lies: the files directly in the
 * folder first, then one group per folder below it under its path, so a row is the file's name and its type and no row repeats
 * a path. On a wide iPad the groups stand in two columns of about equal length (`useTwoColumns`). A tap opens the file (QuickLook), a long press
 * shares it; "+" on the title's line adds files. A code the catalog doesn't have says so, as the module page does, and offers
 * nothing to add (`ownFilesModule`).
 */
export function OwnFilesScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { study, settings } = useSnapshot();
  const { stack } = useLayout();
  const twoColumns = useTwoColumns();
  const module = ownFilesModule(study.catalog, code);
  // The hooks run for an unknown code too (hooks run on every render); the page shows nothing they find.
  const moduleCode: ModuleCode = code ?? "";
  const own = useOwnFiles(moduleCode, [settings.documentStorage.active, settings.documentStorage.moving].join());
  const add = useAddOwnFiles(moduleCode, own.reload);
  const groups = ownFileGroups(own.files).map((group) => <OwnGroup key={group.folder} label={group.label} files={group.files} />);
  if (module.kind === "unknown") {
    return (
      <Screen head={{ title: "Eigene Dateien", back: true }}>
        <EmptyState text="Dieses Modul steht nicht im Katalog." />
      </Screen>
    );
  }
  return (
    <Screen
      head={{
        title: "Eigene Dateien",
        back: true,
        below: <ModuleLine code={module.code} text={module.label} />,
        // While empty, the empty state's main button is the page's one way to add (as an empty Lernplan's).
        actions: own.files.length ? [{ icon: "plus", label: "Datei hinzufügen", onPress: () => void add() }] : [],
      }}
    >
      {own.files.length ? (
        twoColumns ? (
          <Columns columns={2} heights={ownFileGroups(own.files).map((group) => group.files.length + 1)}>
            {groups}
          </Columns>
        ) : (
          <View style={{ gap: stack }}>{groups}</View>
        )
      ) : (
        <EmptyState text="Noch keine eigenen Dateien." action={{ label: "Datei hinzufügen", onPress: () => void add() }} />
      )}
    </Screen>
  );
}

/** The files of one folder: the name without its type, the type as the meta ("RMD"; none for a PDF, which its symbol says). */
function OwnGroup({ label, files }: { label: string | null; files: readonly OwnFileRow[] }) {
  const { colors } = useTheme();
  const { open, share } = useOwnFileActions();
  return (
    <RowGroup label={label ?? undefined}>
      {files.map((file) => {
        const { title, extension } = ownFileName(file.name);
        const type = ownFileType(file.name);
        const longPress = () =>
          showActionSheet({ options: ["Teilen", "Abbrechen"], cancelButtonIndex: 1, title }, (index) => {
            if (index === 0) void share(file);
          });
        return (
          <DenseRow
            key={file.path}
            inline
            leading={<Icon name={fileSymbol(extension)} size={ICON.row} color={colors.muted} />}
            title={title}
            meta={type && type !== "PDF" ? type : undefined}
            end={{ kind: "chevron" }}
            onPress={() => void open(file)}
            onLongPress={longPress}
          />
        );
      })}
    </RowGroup>
  );
}
