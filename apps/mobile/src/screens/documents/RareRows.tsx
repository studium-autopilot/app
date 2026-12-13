import { router } from "expo-router";
import type { ReactElement } from "react";
import type { FileRow, FolderRow } from "../../state/documents";
import { DenseRow } from "../../ui/DenseRow";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { ItemRow } from "./EntryRows";
import { hasRare, type RareKinds } from "./folderKinds";
import { rareSummary } from "./folderText";

/**
 * "Weiteres", the last row of a folder's list (module page declutter, 30.11.; Philip: "Stuff that's Never needed needs to be
 * hidden in Info section or sth"): what a student rarely needs of a folder, behind one row that says what it holds ("5 Gruppen
 * · Forum · 1 leerer Ordner · 1 Datei nicht mehr in ILIAS") and opens its page (`RareScreen`): the places one visits in ILIAS
 * now and then, the folders ILIAS shows empty, and the files ILIAS no longer lists. Opened in place it put five rows of three
 * lines back on the page (round 3). Nothing new goes unnoticed in it: the row carries "1 neu" and "Text geändert" for what
 * waits there. No row without any of it, and a single thing (one forum, one empty folder) stands as its own row instead: a
 * row that only opens one row saves none. At the largest text sizes what it holds breaks between its words, not only between
 * its parts: "1 Ordner ohne Unterlagen ·" kept whole is longer than a phone's line there and broke inside (fit sweep).
 */
export function useRareRows({
  rare,
  folderId,
  roomy,
  folderRow,
  fileRow,
}: {
  rare: RareKinds;
  /** The folder whose rare things these are: its page of them opens. */
  folderId: string;
  roomy: boolean;
  folderRow: (folder: FolderRow) => ReactElement;
  fileRow: (file: FileRow) => ReactElement;
}): ReactElement[] {
  const { colors } = useTheme();
  const { largeText } = useLayout();
  if (!hasRare(rare)) return [];
  const items = rare.places.flatMap((group) => group.items);
  if (items.length + rare.empty.length + rare.removed.length === 1) {
    return [...items.map((item) => <ItemRow key={item.id} item={item} roomy={roomy} />), ...rare.empty.map(folderRow), ...rare.removed.map(fileRow)];
  }
  const fresh = items.filter((item) => item.change?.kind === "new").length;
  const edited = items.some((item) => item.change?.kind === "description");
  return [
    // Its meta under the title on every width: beside it, what it holds broke in two in the module page's column.
    <DenseRow
      roomy={roomy}
      lightTitle
      key="rare"
      leading={<Icon name="tray" size={ICON.row} color={colors.muted} />}
      title="Weiteres"
      states={[...(fresh ? [{ label: `${fresh} neu`, tone: "info" as const }] : []), ...(edited ? [{ label: "Text geändert", tone: "info" as const }] : [])]}
      meta={largeText ? undefined : rareSummary(rare)}
      below={
        largeText ? (
          <Txt variant="meta" tone="muted">
            {rareSummary(rare)}
          </Txt>
        ) : undefined
      }
      end={{ kind: "chevron" }}
      onPress={() => router.push({ pathname: "/unterlagen/weiteres", params: { ordner: folderId } })}
    />,
  ];
}
