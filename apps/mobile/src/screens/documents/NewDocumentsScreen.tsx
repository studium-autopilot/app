import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { FileRow, FolderRow } from "../../state/documents";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, EmptyState, joinParts, keepParts, RowGroup, Screen, SPACE, Swatch, Txt } from "../../ui";
import { moduleLabel, useModuleColour } from "../model/modules";
import { ModuleLine } from "../shared/ModuleLine";
import { useNow } from "../model/useNow";
import { shareTogether } from "../../native/documentFiles";
import { sharesGroup } from "../../platform/shareSheets";
import { SelectionBar } from "./SelectionBar";
import { FolderEntryRow } from "./EntryRows";
import { openFolder } from "./openFolder";
import { FileRowView } from "./FileRowView";
import { filesByTopFolder, folderTitle, newFilesLine } from "./folderText";
import { newFilesByFolder } from "./newFiles";
import { useFileActions } from "./useFileActions";

/**
 * All new files and new versions, by module as in Obsidian's "Neu" (Heute's "61 neue Unterlagen" leads here); with `ordner`
 * (`/unterlagen/neu?ordner=module:S110`, from a module page's "Alle 28 neuen Unterlagen") one course's, by its folders, the
 * course named under the title.
 */
export function NewDocumentsScreen() {
  const { ordner } = useLocalSearchParams<{ ordner?: string }>();
  const { documents, study } = useSnapshotSelector((s) => ({ documents: s.documents, study: s.study }), shallowEqual);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const course = ordner ? documents.modules.find((m) => m.id === ordner) : undefined;
  const shown = ordner ? documents.newFiles.filter((file) => file.topFolderId === ordner) : documents.newFiles;
  return (
    <Screen
      head={{
        title: "Neue Unterlagen",
        back: true,
        below: course ? (
          <ModuleLine
            code={course.moduleCode}
            text={course.moduleCode ? moduleLabel(study.catalog, course.moduleCode) : folderTitle(course)}
          />
        ) : undefined,
        actions: shown.length
          ? [
              {
                label: selecting ? "Fertig" : "Auswählen",
                onPress: () => {
                  setSelecting(!selecting);
                  setSelected(new Set());
                },
              },
            ]
          : undefined,
      }}
    >
      <NewFiles selecting={selecting} selected={selected} onSelected={setSelected} folderId={ordner} />
    </Screen>
  );
}

/**
 * First what is new in a line with "Alle als gelesen markieren", then one group per module or course (the one with the newest
 * file first), headed by the module's square, its name and what is new in it ("S100 Mathe · 2 neu"), its files newest first
 * without the module code the group names. A group's "Alle teilen" sends its files in one share sheet (a module's new slides to GoodNotes in one go),
 * where the binary can. With `folderId` only that course's files, one card per folder of the course they lie in or below
 * (`newFilesByFolder`), headed by the folder's own row ("Übungsblätter  6 neu", which opens the folder) over its new files:
 * as a label, a long folder name stood in two lines of capitals (round 3).
 */
export function NewFiles({
  selecting,
  selected,
  onSelected,
  folderId,
}: {
  selecting: boolean;
  selected: ReadonlySet<string>;
  onSelected: (ids: ReadonlySet<string>) => void;
  folderId?: string | undefined;
}) {
  const { documents, study } = useSnapshotSelector((s) => ({ documents: s.documents, study: s.study }), shallowEqual);
  const actions = useActions();
  const fileActions = useFileActions();
  const { today } = useNow();
  const colourOf = useModuleColour();
  const files = folderId ? documents.newFiles.filter((file) => file.topFolderId === folderId) : documents.newFiles;
  if (!files.length) return <EmptyState text="Keine neuen Unterlagen." />;
  const groupName = (topFolderId: string) => {
    const folder = documents.modules.find((m) => m.id === topFolderId);
    if (!folder) return "Weitere";
    return folder.moduleCode ? moduleLabel(study.catalog, folder.moduleCode) : folderTitle(folder);
  };
  const groupCode = (topFolderId: string) => documents.modules.find((m) => m.id === topFolderId)?.moduleCode ?? null;
  const toggle = (file: FileRow) => {
    const next = new Set(selected);
    if (next.has(file.id)) next.delete(file.id);
    else next.add(file.id);
    onSelected(next);
  };
  const row = (file: FileRow) => (
    <FileRowView
      key={file.id}
      file={file}
      today={today}
      selecting={selecting}
      selected={selected.has(file.id)}
      onOpen={(f) => void fileActions.open(f)}
      onToggle={toggle}
      onShare={(f) => void fileActions.share([f])}
      onSeen={(f) => void fileActions.seen([f])}
    />
  );
  return (
    <>
      {selecting ? (
        <SelectionBar chosen={files.filter((f) => selected.has(f.id))} onSelected={onSelected} />
      ) : (
        <View style={styles.line}>
          <Txt variant="meta" tone="muted" tabular style={styles.flex}>
            {keepParts(newFilesLine(files))}
          </Txt>
          {/* Framed in the accent: in muted text it read as a label, not an action (review o2 #18). */}
          <Button
            label="Alle als gelesen markieren"
            small
            onPress={() => void actions.documents.markDocumentsSeen(files.map((f) => f.id))}
          />
        </View>
      )}
      {folderId
        ? newFilesByFolder(files, documents.folder(folderId), (id) => documents.folder(id)).map((group) => (
            <RowGroup key={group.folder?.id ?? "own"}>
              {[
                ...(group.folder
                  ? [
                      <FolderEntryRow
                        key={`folder:${group.folder.id}`}
                        folder={group.folder}
                        today={today}
                        inList
                        onPress={() => openFolder(group.folder as FolderRow)}
                      />,
                    ]
                  : []),
                ...group.files.map(row),
              ]}
            </RowGroup>
          ))
        : null}
      {(folderId ? [] : filesByTopFolder(files)).map((group) => {
        const code = groupCode(group.topFolderId);
        return (
          // What is new in it follows the name, "S100 Mathe · 2 neu" (a bare "1" at the right said nothing, review o2 #18); in the label
          // it breaks only between parts, where at the right it squeezed the name on a phone beside "Alle teilen".
          <RowGroup
            key={group.topFolderId}
            label={joinParts(groupName(group.topFolderId), newFilesLine(group.files))}
            lead={code ? <Swatch color={colourOf(code)} /> : undefined}
            accessory={
              !selecting && sharesGroup(group.files, shareTogether !== null) ? (
                <Button
                  label="Alle teilen"
                  icon="square.and.arrow.up"
                  variant="quiet"
                  small
                  accessibilityLabel={`Neue Unterlagen von ${groupName(group.topFolderId)} teilen`}
                  onPress={() => void fileActions.share(group.files)}
                />
              ) : undefined
            }
          >
            {group.files.map(row)}
          </RowGroup>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s, flexWrap: "wrap" },
  flex: { flex: 1, minWidth: 140 },
});
