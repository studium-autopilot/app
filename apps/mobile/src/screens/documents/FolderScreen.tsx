import { sessionRoom, type IsoDate } from "@studium-autopilot/core";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import type { FolderContents } from "../../state/documents";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { ChangeList } from "./ChangeList";
import { CoursePages } from "./CoursePage";
import { FolderByKind } from "./FolderByKind";
import { inlineFolder, newsOffPage, pageEntryKeys } from "./folderLayout";
import { folderContext, folderTitle, sessionPageTitle } from "./folderText";
import { openFolder } from "./openFolder";
import { useVisit } from "./useVisit";
import { EmptyState, joinParts, Screen } from "../../ui";

/**
 * A folder of the ILIAS tree by kind, as the module page's Unterlagen (`FolderByKind`); a module's own folder is its module page,
 * so a link to it goes there. The top folder of a course without a module has what a module page shows of ILIAS: what is new
 * or edited that its rows don't show (`newsOffPage`), its new files and its course page. "Auswählen" for several files, "In
 * ILIAS öffnen" for the folder's page; small subfolders show their files on the page (`inlineFolder`).
 */
export function FolderScreen() {
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const documents = useSnapshotSelector((s) => s.documents);
  const { today } = useNow();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const moduleCode = folderId?.startsWith("module:") ? folderId.slice("module:".length) : null;
  useVisit(moduleCode || !folderId ? [] : [folderId]);
  if (moduleCode) return <Redirect href={{ pathname: "/studium/[code]", params: { code: moduleCode } }} />;
  const contents = folderId ? documents.folder(folderId) : null;
  if (!contents) {
    return (
      <Screen head={{ title: "Ordner", back: true }}>
        <EmptyState text="Diesen Ordner gibt es in ILIAS nicht mehr." />
      </Screen>
    );
  }
  const folder = contents.folder;
  const isTop = contents.ancestors.length === 0;
  // Small folders of files show their files on this page (`inlineFolder`).
  const inlined = contents.folders.flatMap((f) => {
    const own = documents.folder(f.id);
    return own && inlineFolder(f, own) ? own.files : [];
  });
  const visibleFiles = [...contents.files, ...inlined];
  const iliasUrl = folder.iliasUrl;
  const barTitle = folder.session
    ? sessionPageTitle(folder.session, today)
    : isTop
      ? folderTitle(folder)
      : folder.title;
  // What the rows below carry as "neu" or "Text geändert" is listed there, not twice (as on the module page).
  const fresh = documents.newFiles.filter((file) => file.topFolderId === folder.id);
  const news = isTop
    ? newsOffPage(
        documents.changes.filter((change) => change.moduleId === folder.id),
        fresh,
        pageEntryKeys(contents, (id) => documents.folder(id)),
      )
    : null;
  const top = news ? (
    <>
      <ChangeList
        changes={news.changes}
        files={news.files}
        total={fresh.length}
        today={today}
        onFolder={openFolder}
        onMore={() => router.push({ pathname: "/unterlagen/neu", params: { ordner: folder.id } })}
      />
      <CoursePages pages={documents.coursePages.filter((page) => page.folderId === folder.id)} withWeek />
    </>
  ) : null;

  return (
    <Screen
      head={{
        title: barTitle,
        back: true,
        below: isTop ? undefined : <FolderContext contents={contents} today={today} />,
        actions: [
          ...(iliasUrl
            ? [{ icon: "safari" as const, label: "In ILIAS öffnen", onPress: () => void Linking.openURL(iliasUrl) }]
            : []),
          ...(visibleFiles.length
            ? [
                {
                  label: selecting ? "Fertig" : "Auswählen",
                  onPress: () => {
                    setSelecting(!selecting);
                    setSelected(new Set());
                  },
                },
              ]
            : []),
        ],
      }}
    >
      {top}
      <FolderByKind contents={contents} today={today} selection={{ selecting, selected, onSelected: setSelected }} />
    </Screen>
  );
}

/**
 * Under a subfolder's or session's title, whose folder it is (review o1: opened from a link or Heute, the page didn't say): the
 * module's square and "S100 Mathe", which open the module's page, or the course's name; a session's number, day and time after
 * it, and its room from the Alma timetable when exactly one room fits (`sessionRoom`; none rather than a guess). It breaks only
 * between its parts ("Kupferbau, Hörsaal / 21" on a phone, review o2).
 */
function FolderContext({ contents, today }: { contents: FolderContents; today: IsoDate }) {
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const context = folderContext(contents, today);
  const code = context.moduleCode;
  const session = contents.folder.session;
  const room = code && session ? sessionRoom(timetable, code, session) : null;
  const text = joinParts(code ? moduleLabel(study.catalog, code) : context.course, context.session, context.when, room);
  return text ? <ModuleLine code={code} text={text} /> : null;
}
