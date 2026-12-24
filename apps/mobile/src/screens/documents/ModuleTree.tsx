import type { IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useMemo, type ReactElement } from "react";
import { View } from "react-native";
import type { FileRow, FolderContents, FolderRow } from "../../state/documents";
import { useActions, useSnapshotSelector } from "../../state/store";
import { count, EmptyState, RowGroup, SearchField, SPACE } from "../../ui";
import { PageText, CoursePages } from "./CoursePage";
import { FolderEntryRow, ItemRow } from "./EntryRows";
import type { FileSelection } from "./FolderByKind";
import { FileRowView } from "./FileRowView";
import {
  chosenFiles,
  flattenTree,
  freshFolder,
  hiddenNew,
  newCount,
  seenChanges,
  type TreeInput,
  type TreeRow,
} from "./treeModel";
import { allNewTitle, otherNews } from "./newFiles";
import { openFolder } from "./openFolder";
import { useRareRows } from "./RareRows";
import { SelectionBar } from "./SelectionBar";
import { searchTree, searchWords } from "./treeSearch";
import { TreePage } from "./TreePage";
import { LinkRow, NoteRow, SessionsRow, TreeLine } from "./TreeRows";
import { useFileActions } from "./useFileActions";
import { useSeenOnLeave } from "./useSeenOnLeave";
import { useTreeMemory, useTreeOpen, type TreeMemory } from "./useTreeOpen";

const freshFile = (file: FileRow) => file.state === "new" || file.newVersion !== null || file.change !== null;

/**
 * The module's Unterlagen as ILIAS's folder tree (Philip, 06.12.: students who only know ILIAS find their files there), one list:
 * the Kursseite on top, then the folders, sessions, files and ILIAS objects in ILIAS's order (`treeModel`), folders opening in
 * place, the student's own files (`own`) and "Weiteres" last. What is new or changed is tinted where it lies, folders open only
 * by hand (`useTreeOpen`), and while any new file isn't in sight, "Alle 28 neuen Unterlagen" leads the tree and opens the
 * course's page of them. A file's row works as everywhere (tap, long press, "Auswählen"). The field
 * above it, "In S100 suchen", narrows the tree to the titles that hold what is typed, under their folders (`searchTree`). What is
 * open and the search are the page's (`memory`), so they outlast a switch of its parts.
 */
export function ModuleTree({
  contents,
  today,
  selection,
  own,
  memory,
}: {
  contents: FolderContents;
  today: IsoDate;
  selection: FileSelection;
  own: ReactElement | null;
  memory?: TreeMemory;
}) {
  const documents = useSnapshotSelector((s) => s.documents);
  const { markChangesSeen } = useActions().documents;
  const actions = useFileActions();
  const see = useSeenOnLeave();
  const fallback = useTreeMemory();
  const kept = memory ?? fallback;
  const id = contents.folder.id;
  const pages = documents.coursePages.filter((page) => page.folderId === id);
  // On the data only: `own` is a new element each render, and the tree and its news would be worked out again at every key
  // typed in the search.
  const hasOwn = own !== null;
  const input: TreeInput = useMemo(
    () => ({
      root: contents,
      today,
      innerOf: (folder: string) => documents.folder(folder),
      coursePage: pages.length > 0,
      own: hasOwn,
    }),
    [contents, today, documents, pages.length, hasOwn],
  );
  const fresh = useMemo(() => documents.newFiles.filter((file) => file.topFolderId === id), [documents, id]);
  const { isOpen, toggle } = useTreeOpen(kept);
  const { query, setQuery } = kept;
  const searching = searchWords(query).length > 0;
  const rows = useMemo(
    () => (searching ? searchTree(input, query, isOpen) : flattenTree(input, isOpen)),
    [searching, input, query, isOpen],
  );
  const { selecting, selected, onSelected } = selection;
  // A folder standing open shows what it holds: its own "neu" or edit goes when the page is left.
  const seen = JSON.stringify(seenChanges(rows));
  useEffect(() => {
    see(JSON.parse(seen) as string[]);
  }, [seen, see]);

  const choose = (file: FileRow) => {
    const next = new Set(selected);
    if (next.has(file.id)) next.delete(file.id);
    else next.add(file.id);
    onSelected(next);
  };
  const fileRow = (file: FileRow) => (
    <FileRowView
      file={file}
      today={today}
      selecting={selecting}
      selected={selected.has(file.id)}
      onOpen={(f) => {
        // Opening a file sees an edit of what ILIAS writes under it.
        if (f.change) void markChangesSeen([f.change.id]);
        void actions.open(f);
      }}
      onToggle={choose}
      onShare={(f) => void actions.share([f])}
      onSeen={(f) => void actions.seen([f])}
      roomy={false}
    />
  );
  // Behind "Weiteres", a folder opens its own page, as everywhere else.
  const pageFolder = (folder: FolderRow) => (
    <FolderEntryRow folder={folder} today={today} inList roomy={false} onPress={() => openFolder(folder)} />
  );

  const line = (row: TreeRow, tinted: boolean, leaf: boolean, element: ReactElement) => (
    <TreeLine key={row.key} depth={row.depth} tinted={tinted} leaf={leaf}>
      {element}
    </TreeLine>
  );
  const draw = (row: TreeRow): ReactElement => {
    switch (row.kind) {
      case "coursePage": {
        const changes = pages.flatMap((page) => (page.change ? [page.change] : []));
        const open = isOpen(row.key);
        const onToggle = () => {
          if (!open) see(changes.map((change) => change.id));
          toggle(row.key);
        };
        return line(
          row,
          changes.length > 0 && !open,
          true,
          <TreePage
            title="Kursseite"
            changes={changes}
            today={today}
            open={open}
            onToggle={onToggle}
            body={<CoursePages pages={pages} />}
          />,
        );
      }
      case "page": {
        const page = documents.folder(row.folderId);
        const changes = page?.pageChange ? [page.pageChange] : [];
        const open = isOpen(row.key);
        const onToggle = () => {
          if (!open) see(changes.map((change) => change.id));
          toggle(row.key);
        };
        return line(
          row,
          changes.length > 0 && !open,
          true,
          <TreePage
            title="Seitentext"
            changes={changes}
            today={today}
            open={open}
            onToggle={onToggle}
            body={<PageText blocks={page?.page ?? []} change={page?.pageChange ?? null} />}
          />,
        );
      }
      case "note":
        return line(row, false, true, <NoteRow note={row.note} url={row.url} />);
      case "folder":
        return line(
          row,
          freshFolder(row.folder),
          false,
          <FolderEntryRow
            folder={row.folder}
            today={today}
            inList
            roomy={false}
            open={row.open}
            loose={row.depth > 0}
            onPress={row.fixed ? undefined : () => toggle(row.key)}
          />,
        );
      case "sessions":
        return line(
          row,
          row.folders.some(freshFolder),
          false,
          <SessionsRow folders={row.folders} open={row.open} onPress={row.fixed ? undefined : () => toggle(row.key)} />,
        );
      case "allSessions":
        return line(
          row,
          false,
          true,
          <LinkRow
            title={`Alle ${count(row.count, "Sitzung", "Sitzungen")}`}
            symbol="calendar"
            onPress={() => router.push({ pathname: "/unterlagen/sitzungen", params: { ordner: row.parentId } })}
          />,
        );
      case "allNew":
        return line(
          row,
          true,
          true,
          <LinkRow
            title={allNewTitle(row.count)}
            meta={otherNews(newCount(contents.folder), row.count)}
            symbol="doc.badge.plus"
            onPress={() => router.push({ pathname: "/unterlagen/neu", params: { ordner: id } })}
          />,
        );
      case "file":
        return line(row, freshFile(row.file), true, fileRow(row.file));
      case "item":
        return line(row, row.item.change !== null, true, <ItemRow item={row.item} roomy={false} />);
      case "own":
        return line(row, false, true, own ?? <View />);
      case "rare":
        return <RareLines key={row.key} row={row} folderRow={pageFolder} fileRow={fileRow} />;
    }
  };

  const shown =
    !searching && hiddenNew(rows, fresh)
      ? [{ key: "allNew", depth: 0, kind: "allNew" as const, count: fresh.length }, ...rows]
      : rows;
  return (
    <View style={{ gap: SPACE.m }}>
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={`In ${contents.folder.moduleCode ?? contents.folder.title} suchen`}
      />
      {selecting ? <SelectionBar chosen={chosenFiles(selected, documents.file)} onSelected={onSelected} /> : null}
      {searching && !rows.length ? (
        <EmptyState text="Keine Unterlage gefunden." />
      ) : (
        <RowGroup>{shown.map(draw)}</RowGroup>
      )}
    </View>
  );
}

/** "Weiteres" at its level, tinted while something new waits in it (`useRareRows`: one row, or the one thing itself). */
function RareLines({
  row,
  folderRow,
  fileRow,
}: {
  row: Extract<TreeRow, { kind: "rare" }>;
  folderRow: (folder: FolderRow) => ReactElement;
  fileRow: (file: FileRow) => ReactElement;
}) {
  const elements = useRareRows({ rare: row.rare, folderId: row.folderId, roomy: false, folderRow, fileRow });
  const tinted = row.rare.places.some((group) => group.changes.length > 0);
  return (
    <>
      {elements.map((element, index) => (
        <TreeLine key={index} depth={row.depth} tinted={tinted} leaf>
          {element}
        </TreeLine>
      ))}
    </>
  );
}
