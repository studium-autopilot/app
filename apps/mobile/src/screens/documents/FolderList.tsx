import type { IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import { useActions, useSnapshotSelector } from "../../state/store";
import { count, DenseRow, Icon, ICON, RowGroup, SPACE, useLayout, useTheme } from "../../ui";
import { SelectionBar } from "./SelectionBar";
import { FileRowView, plainFileTitle } from "./FileRowView";
import { shelfName, type RareKinds } from "./folderKinds";
import {
  columnSplit,
  groupRuns,
  inlineFolder,
  labelGroups,
  latestFirst,
  type ListPart,
  repeatsFirstRow,
  solutionsLast,
  untitledFirst,
} from "./folderLayout";
import { folderLine } from "./folderText";
import { useRareRows } from "./RareRows";
import type { SessionShelf } from "./sessionCells";
import { useFileActions } from "./useFileActions";
import { FolderEntryRow, ItemRow } from "./EntryRows";

/**
 * From this column width per unit of text size small folders of files stand two to a line (as `roomSideBySide` counts the
 * module page's columns): at 1.35× and 2× in a 700–944 pt window a half held no long word of a file's title ("Übungsblat|t",
 * "Gegensta|nd", "Uncertaint|y", text-fit sweep of 01.12.). At the standard text size from 700 pt, as before.
 */
const TWO_UP_MIN = 700;
/** On a wide iPad a group of at least this many rows stands in two columns: at full width a row was mostly empty line. */
const TWO_COLUMNS_ROWS = 6;
/** Up to this text size: in half a page's width a larger text broke ILIAS's file names inside ("Vorlesung_4_Kerndichten_und_H|istogramme"). */
const TWO_COLUMNS_TEXT = 1.2;

/** Whether a long list of documents has the room for two columns: a wide iPad at the standard text sizes. */
export function useTwoColumns(): boolean {
  const { wide } = useLayout();
  const { fontScale } = useWindowDimensions();
  return wide && fontScale <= TWO_COLUMNS_TEXT;
}

export interface FolderListProps {
  contents: FolderContents;
  /** The course's sessions, the list's first rows (`sessionShelf`): the one to open now, and the row that opens them all. */
  sessions?: SessionShelf;
  /** The folders, then the files, each in ILIAS order (`folderKinds`' shelf). */
  shelf: readonly ListPart[];
  /** The material that opens ILIAS (tests, links, exercises), after the shelf. */
  items: readonly ItemEntry[];
  /** What folds into the list's last row, "Weiteres" (`useRareRows`). */
  rare: RareKinds;
  today: IsoDate;
  selecting: boolean;
  selected: ReadonlySet<string>;
  onSelected: (ids: ReadonlySet<string>) => void;
  onFolder: (folder: FolderRow) => void;
  /** 17 pt titles on an iPad (`DenseRow roomy`); the module page sets its documents at the rows' 15 pt, under its dates. */
  roomy?: boolean;
}

/**
 * A folder's rows as one list (`FolderByKind` hands it the parts): first the course's sessions, the one to open now and "Alle 14
 * Sitzungen", which opens their page; then the folders and files in ILIAS order, each with what ILIAS writes under it and its
 * news ("neu", "Text geändert" with the edit), then the material that opens ILIAS, and
 * last "Weiteres", which opens what is rarely needed (`useRareRows`). A folder's name is semibold and a file's regular: the
 * folders are where a student goes on, and with every row semibold none stood out (module page declutter, round 3).
 * A small folder of files (`inlineFolder`) shows its files under its name, without the name where its first file says it
 * (`repeatsFirstRow`); side by side, two to a line, from 700 pt per unit of text size, as on Obsidian's module page; a run of
 * them numbered week by week stands latest first (`latestFirst`). On a wide iPad a group of six or more rows stands in two columns, at the
 * standard text sizes.
 */
export function FolderList({
  contents,
  sessions,
  shelf,
  items: material,
  rare,
  today,
  selecting,
  selected,
  onSelected,
  onFolder,
  roomy = true,
}: FolderListProps) {
  const actions = useFileActions();
  const { colors } = useTheme();
  const { markChangesSeen } = useActions().documents;
  const documents = useSnapshotSelector((s) => s.documents);
  const { width } = useLayout();
  const { fontScale } = useWindowDimensions();
  const twoColumns = useTwoColumns();
  const twoUp = width / Math.max(fontScale, 1) >= TWO_UP_MIN;
  const columnsOf = (rows: readonly ReactElement[]) => (twoColumns && rows.length >= TWO_COLUMNS_ROWS ? 2 : 1);
  const files = new Map(contents.files.map((f) => [f.id, f]));
  const folders = new Map(contents.folders.map((f) => [f.id, f]));
  const toggle = (file: FileRow) => {
    const next = new Set(selected);
    if (next.has(file.id)) next.delete(file.id);
    else next.add(file.id);
    onSelected(next);
  };
  // Opening a folder sees it when it is new, and an edit of what ILIAS writes under it.
  const open = (folder: FolderRow) => {
    if (folder.change) void markChangesSeen([folder.change.id]);
    onFolder(folder);
  };
  // Each row's estimated height, for where a long group breaks into its second column (`columnSplit`).
  const weight = new Map<string, number>();
  const note = (key: string, description: string) => weight.set(key, description ? 1.1 : 1);
  const folderRow = (folder: FolderRow) => {
    note(`folder:${folder.id}`, folder.description);
    return (
      <FolderEntryRow
        key={`folder:${folder.id}`}
        folder={folder}
        today={today}
        inList
        roomy={roomy}
        onPress={() => open(folder)}
      />
    );
  };
  const fileRow = (file: FileRow) => {
    note(`file:${file.id}`, file.description);
    return (
      <FileRowView
        key={`file:${file.id}`}
        file={file}
        today={today}
        selecting={selecting}
        selected={selected.has(file.id)}
        onOpen={(f) => {
          // Opening a file sees an edit of what ILIAS writes under it.
          if (f.change) void markChangesSeen([f.change.id]);
          void actions.open(f);
        }}
        onToggle={toggle}
        onShare={(f) => void actions.share([f])}
        onSeen={(f) => void actions.seen([f])}
        roomy={roomy}
      />
    );
  };
  const rareRows = useRareRows({ rare, folderId: contents.folder.id, roomy, folderRow, fileRow });
  // A subfolder's own name, its page's title; a course's top folder is its module page and names its own rows "Weitere".
  const pageTitle = contents.ancestors.length ? folderLine(contents.folder, today).title : null;
  // Runs of rows in ILIAS order; a small folder of files is a group of its own under its name.
  const groups: { key: string; label?: string; inline?: boolean; plain?: boolean; rows: ReactElement[] }[] = [
    { key: "start", rows: [] },
  ];
  const shownFiles = [...contents.files];
  let rows = groups[0]?.rows ?? [];
  rows.push(...(sessions?.rows ?? []).map((cell) => folderRow(cell.folder)));
  if (sessions && sessions.all !== null) {
    rows.push(
      <DenseRow
        roomy={roomy}
        inline
        key="sessions"
        leading={<Icon name="calendar" size={ICON.row} color={colors.muted} />}
        title={`Alle ${count(sessions.all, "Sitzung", "Sitzungen")}`}
        states={sessions.news ? [{ label: "neu", tone: "info" }] : undefined}
        end={{ kind: "chevron" }}
        onPress={() => router.push({ pathname: "/unterlagen/sitzungen", params: { ordner: contents.folder.id } })}
      />,
    );
  }
  for (const part of shelf) {
    if (part.kind !== "entry") continue;
    const { entry } = part;
    const folder = entry.kind === "folder" ? folders.get(entry.id) : undefined;
    const file = entry.kind === "file" ? files.get(entry.id) : undefined;
    const inner = folder ? documents.folder(folder.id) : null;
    if (folder && inner && inlineFolder(folder, inner)) {
      const [first] = inner.files;
      groups.push({
        key: folder.id,
        label: folder.title,
        inline: true,
        plain: repeatsFirstRow(folder.title, first ? plainFileTitle(first) : undefined),
        rows: inner.files.map(fileRow),
      });
      shownFiles.push(...inner.files);
      rows = [];
      groups.push({ key: `after:${folder.id}`, rows });
      continue;
    }
    if (folder) rows.push(folderRow(folder));
    if (file) rows.push(fileRow(file));
  }
  const end: ReactElement[] = material.map((item) => {
    note(`item:${item.id}`, item.description);
    return <ItemRow key={`item:${item.id}`} item={item} roomy={roomy} />;
  });
  end.push(...rareRows);
  // One list; beside groups under their folders' names the end is a group of its own, after the solutions (`solutionsLast`).
  const grouped = groups.some((group) => group.inline);
  if (!grouped) rows.push(...end);
  // On a course's top the rows before the first small folder say what they are ("Ordner"): "Weitere" is for what follows the
  // named groups, and read as the first label under "Unterlagen" (round 2).
  const [start] = groups;
  const startHolds = (kind: string) => Boolean(start?.rows.some((row) => String(row.key).startsWith(kind)));
  const startName = grouped && pageTitle === null ? shelfName(startHolds("folder:"), startHolds("file:")) : null;
  if (start && startName) start.label = startName;
  return (
    <View style={styles.wrap}>
      {selecting && shownFiles.length ? (
        <SelectionBar chosen={shownFiles.filter((f) => selected.has(f.id))} onSelected={onSelected} />
      ) : null}
      {groupRuns(
        untitledFirst(
          solutionsLast(
            labelGroups(
              groups.filter((group) => group.rows.length),
              pageTitle ?? "Weitere",
            ),
          ),
          pageTitle,
        ),
      ).map((run) =>
        run.length > 1 && twoUp ? (
          <View key={run[0]?.key} style={styles.pairs}>
            {latestFirst(run).map((group) => (
              <View key={group.key} style={styles.half}>
                <RowGroup label={group.plain ? undefined : group.label}>{group.rows}</RowGroup>
              </View>
            ))}
            {/* An odd last group keeps its half: alone on its line it grew to the full width, twice the others' (round 3). */}
            {run.length % 2 ? <View style={styles.half} /> : null}
          </View>
        ) : (
          latestFirst(run).map((group) => {
            const columns = columnsOf(group.rows);
            const split =
              columns === 2 ? columnSplit(group.rows.map((row) => weight.get(String(row.key)) ?? 1)) : undefined;
            return (
              <RowGroup key={group.key} label={group.plain ? undefined : group.label} columns={columns} split={split}>
                {group.rows}
              </RowGroup>
            );
          })
        ),
      )}
      {grouped && end.length ? <RowGroup label="In ILIAS">{end}</RowGroup> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.m },
  pairs: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.m },
  half: { flexGrow: 1, flexBasis: "40%", minWidth: 280 },
});
