import type { IsoDate } from "@studium-autopilot/core";
import { Linking, StyleSheet, View } from "react-native";
import type { FolderContents } from "../../state/documents";
import { useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { PageText } from "./CoursePage";
import { folderKinds, hasRare } from "./folderKinds";
import { folderLayout, showsNothing } from "./folderLayout";
import { FolderList } from "./FolderList";
import { openFolder } from "./openFolder";
import { sessionCells, sessionShelf } from "./sessionCells";

/** Selecting files for Teilen and Als gelesen markieren, from the page's "Auswählen". */
export interface FileSelection {
  selecting: boolean;
  selected: ReadonlySet<string>;
  onSelected: (ids: ReadonlySet<string>) => void;
}

/**
 * One folder by kind (`folderKinds`; module page redesign, 30.11.), a folder's own screen (`/unterlagen/<id>`, from Heute, Neue
 * Unterlagen and the search; the module page shows its folder as ILIAS's tree, `ModuleTree`): what the teacher wrote on the
 * folder's own page, then one list across the page (`FolderList`): the course's sessions (`sessionShelf`: the one to open now
 * and "Alle 14 Sitzungen", which opens their page), its other folders and files in ILIAS order, the material that opens ILIAS
 * and, last, "Weiteres", which opens what is rarely needed (places to visit now and then, empty folders, files ILIAS no longer
 * lists). One card under the page's head, without labels: "Sitzungen" over tiles and "Ordner und Dateien" over the rows named
 * what their symbols show (module page declutter, round 3). A folder ILIAS showed unexpectedly says so; one not read yet, or
 * empty, says that instead of its parts. `roomy`: 17 pt titles on an iPad.
 */
export function FolderByKind({ contents, today, selection, roomy = true }: { contents: FolderContents; today: IsoDate; selection: FileSelection; roomy?: boolean }) {
  const { documents } = useSnapshot();
  const innerOf = (id: string) => documents.folder(id);
  const layout = folderLayout(contents, today, innerOf);
  const kinds = folderKinds(contents, layout, innerOf);
  const { folder } = contents;
  const empty = showsNothing(contents);
  const sessions = sessionShelf(sessionCells(kinds.sessions, today), today);
  const listed = kinds.sessions.length > 0 || kinds.shelf.length > 0 || kinds.items.length > 0 || hasRare(kinds.rare);
  return (
    <>
      {folder.unreadable ? <IliasLine text="ILIAS zeigt diesen Ordner anders als erwartet." url={folder.iliasUrl} /> : null}
      {contents.page.length ? <PageText blocks={contents.page} change={contents.pageChange} /> : null}
      {empty ? (
        folder.pending ? (
          <IliasLine text="Noch nicht abgerufen, die nächste Aktualisierung holt ihn." tone="muted" url={folder.iliasUrl} />
        ) : folder.unreadable ? null : (
          <EmptyState text="Dieser Ordner ist leer." />
        )
      ) : null}
      {listed ? (
        <FolderList
          contents={contents}
          sessions={sessions}
          shelf={kinds.shelf}
          items={kinds.items}
          rare={kinds.rare}
          today={today}
          onFolder={openFolder}
          roomy={roomy}
          {...selection}
        />
      ) : null}
    </>
  );
}

/**
 * ILIAS showed the folder in a way the app doesn't know, or the sync hasn't read it yet: it may hold more than listed here, and
 * ILIAS has it all.
 */
function IliasLine({ text, tone = "warn", url }: { text: string; tone?: "warn" | "muted"; url: string | null }) {
  return (
    <View style={styles.line}>
      <Txt variant="meta" tone={tone} style={styles.flex}>
        {text}
      </Txt>
      {url ? <Button label="In ILIAS öffnen" icon="safari" small onPress={() => void Linking.openURL(url)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  flex: { flex: 1 },
});
