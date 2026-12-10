import { toBerlin, type IsoDate } from "@studium-autopilot/core";
import { useState, type ReactElement } from "react";
import { Linking, StyleSheet, View } from "react-native";
import type { ChangeEntry, FileRow, FolderRow } from "../../state/documents";
import { useActions } from "../../state/store";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { count, joinParts, shortDate } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { DiffText, UnitChanges } from "./DiffText";
import { diffPreview } from "./diffPreview";
import { DenseRow } from "../../ui/DenseRow";
import { FileRowView, plainFileTitle } from "./FileRowView";
import { changesByNeed } from "./folderLayout";
import { newsFileRows } from "./newFiles";
import { changeSymbol, folderLine, itemMeta } from "./folderText";
import { useFileActions } from "./useFileActions";
import { useSeenOnLeave } from "./useSeenOnLeave";

export interface ChangeListProps {
  changes: readonly ChangeEntry[];
  /** The module's new files and new versions, newest first: three as their rows (`readingFirst`), the rest behind one row (`onMore`). */
  files: readonly FileRow[];
  today: IsoDate;
  onFolder: (folder: FolderRow) => void;
  /** The group's label: "Neu und geändert" on a module's page, the module's name on Änderungen; null under a head naming it. */
  label?: string | null;
  /** 17 pt titles on an iPad (`DenseRow roomy`); the module page sets its documents at the rows' 15 pt, under its dates. */
  roomy?: boolean;
  /** False under a head that names the list ("Neu und geändert"): its rows then leave out "neu" and keep what differs ("Text geändert", "neue Fassung"). */
  tagNew?: boolean;
  /** Opens the page with every new file of the course, by folder; without it all of them are rows here. */
  onMore?: () => void;
  /** How many new files that page lists, the course's (`files` leaves out what the course's own page shows as rows). */
  total?: number;
}

/**
 * "Neu und geändert": what teachers edited and what appeared in the module's ILIAS course, edits first (`changesByNeed`), and
 * its new files, so nothing goes unnoticed in a folder or a folded page (Philip, 11.11.). An edit is a row with its first edited
 * line, from the sentence its change begins in (`diffPreview`: new words marked, removed ones struck, never cut); expanding it
 * shows every edited line and counts as seen ("bis man ausklappt").
 * Something new is seen when opened (tapped, where the app can't open it), a file when it is opened. Nothing else sees a change:
 * one never expanded stays marked.
 */
/**
 * This many new files stand as their rows, three on an iPad and two on a phone, where the list stands over the Unterlagen:
 * what a student reads first, then the newest. The rest are behind one row, "Alle 28 neuen Unterlagen", which opens the
 * course's page of new files and names what that page lists (`newsFileRows`): opened in place, twenty-two rows added three
 * screens to a phone's page (round 2).
 */
const DIRECT_FILES = { regular: 3, compact: 2 } as const;

export function ChangeList({ changes, files, today, onFolder, label = "Neu und geändert", roomy = true, tagNew = true, onMore, total = files.length }: ChangeListProps) {
  const { colors } = useTheme();
  const fileActions = useFileActions();
  const see = useSeenOnLeave();
  const { regular } = useLayout();
  if (!changes.length && !files.length) return null;
  const fileRow = (file: FileRow) => (
    <FileRowView
      key={file.id}
      file={file}
      today={today}
      selecting={false}
      selected={false}
      onOpen={(f) => void fileActions.open(f)}
      onToggle={() => undefined}
      onShare={(f) => void fileActions.share([f])}
      onSeen={(f) => void fileActions.seen([f])}
      roomy={roomy}
      tagNew={tagNew}
    />
  );
  const rows: ReactElement[] = changesByNeed(changes).map((change) => (
    <ChangeRow key={change.id} change={change} today={today} onFolder={onFolder} onExpand={() => see([change.id])} roomy={roomy} tagNew={tagNew} />
  ));
  // By name (a row "25 neue Unterlagen" with one file's name beside it told nothing, module page declutter 30.11.).
  const { direct, all } = newsFileRows(files, onMore ? (regular ? DIRECT_FILES.regular : DIRECT_FILES.compact) : null, total);
  rows.push(...direct.map(fileRow));
  if (all !== null && onMore) {
    rows.push(
      <DenseRow
        roomy={roomy}
        inline
        lightTitle
        key="files"
        leading={<Icon name="doc.on.doc" size={16} color={colors.muted} />}
        title={`Alle ${count(all, "neue Unterlage", "neuen Unterlagen")}`}
        end={{ kind: "chevron" }}
        onPress={onMore}
      />,
    );
  }
  return <RowGroup label={label ?? undefined}>{rows}</RowGroup>;
}

interface ChangeRowProps {
  change: ChangeEntry;
  today: IsoDate;
  onFolder: (folder: FolderRow) => void;
  onExpand: () => void;
  roomy: boolean;
  tagNew: boolean;
}

function ChangeRow({ change, today, onFolder, onExpand, roomy, tagNew }: ChangeRowProps) {
  const { colors } = useTheme();
  const actions = useActions();
  const files = useFileActions();
  const [open, setOpen] = useState(false);
  const day = shortDate(toBerlin(change.at).date, today);
  const entry = change.entry;
  const url = entry?.kind === "item" ? entry.row.iliasUrl : null;
  const title = !entry ? "Kursseite" : entry.kind === "folder" ? folderLine(entry.row, today).title : entry.kind === "file" ? plainFileTitle(entry.row) : entry.row.title;
  const openPlace = entry?.kind === "folder" ? () => onFolder(entry.row) : entry?.kind === "file" ? () => void files.open(entry.row) : url ? () => void Linking.openURL(url) : null;
  // Every row leads with what it is, as a file's row does beside it.
  const leading = <Icon name={changeSymbol(entry)} size={16} color={colors.muted} />;
  if (change.kind === "new") {
    return (
      <DenseRow
        roomy={roomy}
        inline
        leading={leading}
        title={title}
        states={tagNew ? [{ label: "neu", tone: "info" }] : undefined}
        meta={joinParts(entry?.kind === "item" ? itemMeta(entry.row, today) : entry?.kind === "folder" ? folderLine(entry.row, today).meta : null, day)}
        end={entry?.kind === "folder" ? { kind: "chevron" } : url ? { kind: "safari" } : undefined}
        onPress={() => {
          void actions.markChangesSeen([change.id]);
          openPlace?.();
        }}
      />
    );
  }
  const [first] = change.units;
  const more = change.units.length - 1;
  // An edited page names where it is: a folder's own text, or the Kursseite; a description belongs to the row it stands under.
  const where = change.kind === "page" ? (entry ? "Seitentext" : null) : "Beschreibung";
  return (
    <DenseRow
      roomy={roomy}
      inline
      leading={leading}
      title={title}
      states={[{ label: "Text geändert", tone: "info" }]}
      meta={joinParts(where, day)}
      below={
        open ? (
          <View style={styles.open}>
            <UnitChanges units={change.units} variant="meta" />
            {openPlace ? (
              <View style={styles.place}>
                <Button label={entry?.kind === "item" ? "In ILIAS öffnen" : "Öffnen"} variant="quiet" small onPress={openPlace} />
              </View>
            ) : null}
          </View>
        ) : first ? (
          <>
            <DiffText parts={diffPreview(first.parts)} variant="meta" />
            {more > 0 ? (
              <Txt variant="small" tone="muted">
                {`und ${count(more, "weitere Stelle", "weitere Stellen")}`}
              </Txt>
            ) : null}
          </>
        ) : null
      }
      end={{ kind: "disclosure", open }}
      onPress={() => {
        if (!open) onExpand();
        setOpen(!open);
      }}
      accessibilityLabel={`${title}, Text geändert, ${open ? "zuklappen" : "aufklappen"}`}
    />
  );
}

const styles = StyleSheet.create({
  open: { gap: SPACE.s },
  place: { alignItems: "flex-start" },
});
