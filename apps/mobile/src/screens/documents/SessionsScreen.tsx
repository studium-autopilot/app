import { useLocalSearchParams } from "expo-router";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { count, EmptyState, joinParts, Screen } from "../../ui";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { folderTitle } from "./folderText";
import { openFolder } from "./openFolder";
import { SessionTiles } from "./SessionTiles";

/**
 * A course's sessions on their own page (`/unterlagen/sitzungen?ordner=module:S100`, from "Alle 14 Sitzungen" in the course's
 * list; module page declutter, round 3): every session as a tile in date order (`SessionTiles`), this week's framed, under the
 * course's name, which leads back to its module. A tile opens the session's folder.
 */
export function SessionsScreen() {
  const { ordner } = useLocalSearchParams<{ ordner?: string }>();
  const { documents, study } = useSnapshotSelector((s) => ({ documents: s.documents, study: s.study }), shallowEqual);
  const { today } = useNow();
  const contents = ordner ? documents.folder(ordner) : null;
  const sessions = contents?.folders.filter((folder) => folder.session) ?? [];
  const code = contents?.folder.moduleCode ?? null;
  return (
    <Screen
      head={{
        title: "Sitzungen",
        back: true,
        below: contents ? (
          <ModuleLine
            code={code}
            text={joinParts(
              code ? moduleLabel(study.catalog, code) : folderTitle(contents.folder),
              count(sessions.length, "Sitzung", "Sitzungen"),
            )}
          />
        ) : undefined,
      }}
    >
      {sessions.length ? (
        <SessionTiles sessions={sessions} moduleCode={code} today={today} onFolder={openFolder} />
      ) : (
        <EmptyState text="Dieser Kurs hat keine Sitzungen." />
      )}
    </Screen>
  );
}
