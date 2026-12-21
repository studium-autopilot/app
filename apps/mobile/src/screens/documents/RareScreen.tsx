import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { EmptyState, itemTypeLabel, itemTypePlural, joinParts, RowGroup, Screen, useLayout } from "../../ui";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { FolderEntryRow, ItemRow } from "./EntryRows";
import { FileRowView } from "./FileRowView";
import { folderKinds, hasRare } from "./folderKinds";
import { folderLayout } from "./folderLayout";
import { folderContext, folderTitle } from "./folderText";
import { openFolder } from "./openFolder";
import { useFileActions } from "./useFileActions";
import { useSeenOnLeave } from "./useSeenOnLeave";

/**
 * What a student rarely needs of a folder, on its own page (`/unterlagen/weiteres?ordner=module:S110`, from the row "Weiteres"
 * of the folder's list; module page declutter, round 3): the places one visits in ILIAS now and then, one group per kind under
 * its name ("Gruppen", "Forum"), each place its row with what ILIAS says of it; then the folders with nothing to open in them
 * (empty, or only a line of the teacher's) and the files ILIAS no longer lists, whose copies stay on the device. Under the title whose it is, which leads back to the module.
 * Opening the page sees what was new or edited among the places, once the student leaves it (`useSeenOnLeave`).
 */
export function RareScreen() {
  const { ordner } = useLocalSearchParams<{ ordner?: string }>();
  const { documents, study } = useSnapshotSelector((s) => ({ documents: s.documents, study: s.study }), shallowEqual);
  const { today } = useNow();
  const { stack } = useLayout();
  const files = useFileActions();
  const see = useSeenOnLeave();
  const contents = ordner ? documents.folder(ordner) : null;
  const innerOf = (id: string) => documents.folder(id);
  const rare = contents ? folderKinds(contents, folderLayout(contents, today, innerOf), innerOf).rare : null;
  const waiting = rare?.places.flatMap((group) => group.changes) ?? [];
  const waitingKey = waiting.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids as one key: the list is a new array on every render
  useEffect(() => see(waiting), [see, waitingKey]);
  const context = contents ? folderContext(contents, today) : null;
  const top = contents?.ancestors.length === 0;
  const whose =
    contents && context
      ? joinParts(
          context.moduleCode
            ? moduleLabel(study.catalog, context.moduleCode)
            : (context.course ?? folderTitle(contents.folder)),
          top ? null : contents.folder.title,
        )
      : "";
  // A group says its kind once several stand on the page; alone, the row's own meta does.
  const several = rare
    ? rare.places.length + Number(rare.empty.length > 0) + Number(rare.removed.length > 0) > 1
    : false;
  return (
    <Screen
      head={{
        title: "Weiteres",
        back: true,
        below: whose ? <ModuleLine code={context?.moduleCode ?? null} text={whose} /> : undefined,
      }}
    >
      {rare && hasRare(rare) ? (
        <View style={{ gap: stack }}>
          {rare.places.map((group) => (
            <RowGroup
              key={group.type}
              label={
                several ? (group.items.length > 1 ? itemTypePlural(group.type) : itemTypeLabel(group.type)) : undefined
              }
            >
              {group.items.map((item) => (
                <ItemRow key={item.id} item={item} kindNamed={several} />
              ))}
            </RowGroup>
          ))}
          {rare.empty.length ? (
            <RowGroup
              label={
                several
                  ? rare.empty.every((folder) => folder.empty)
                    ? "Leere Ordner"
                    : "Ordner ohne Unterlagen"
                  : undefined
              }
            >
              {rare.empty.map((folder) => (
                <FolderEntryRow
                  key={folder.id}
                  folder={folder}
                  today={today}
                  inList
                  onPress={() => openFolder(folder)}
                />
              ))}
            </RowGroup>
          ) : null}
          {rare.removed.length ? (
            <RowGroup label={several ? "Nicht mehr in ILIAS" : undefined}>
              {rare.removed.map((file) => (
                <FileRowView
                  key={file.id}
                  file={file}
                  today={today}
                  selecting={false}
                  selected={false}
                  onOpen={(f) => void files.open(f)}
                  onToggle={() => undefined}
                  onShare={(f) => void files.share([f])}
                  onSeen={(f) => void files.seen([f])}
                />
              ))}
            </RowGroup>
          ) : null}
        </View>
      ) : (
        <EmptyState text="Hier liegt nichts Weiteres." />
      )}
    </Screen>
  );
}
