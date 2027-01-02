/**
 * What a module's page shows of ILIAS: this week's rows of the course page's week plan (`ModuleWeekPlan`, under its next
 * dates) and its Unterlagen (`ModuleFiles`: the module's folder as ILIAS's tree, `ModuleTree`, with the Kursseite on top). The
 * module's folder has no screen of its own: this is it.
 */
import { catalogModule, type IsoDate, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { loginLock } from "../../runtime/loginLock";
import { EmptyState, LockCard, RowGroup, Section, SPACE, Txt } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { documentsLanding, storageProblem } from "../settings/storageText";
import { planElsewhere } from "../model/planElsewhere";
import { ElsewhereNote } from "../shared/ElsewhereNote";
import { VpnNotice } from "../shared/VpnNotice";
import type { FileSelection } from "./FolderByKind";
import { NOT_ALL_READ } from "./folderText";
import { ModuleTree } from "./ModuleTree";
import type { TreeMemory } from "./useTreeOpen";
import { OwnFilesRow, useAddOwnFiles, useOwnFiles } from "./OwnFiles";
import { RefreshLine } from "./RefreshLine";
import { ThisWeek } from "./ThisWeek";

/** The module's folder in the ILIAS tree, `module:<code>` (`documentsView`). */
export const moduleFolderId = (code: ModuleCode) => `module:${code}`;

const NO_SELECTION: FileSelection = { selecting: false, selected: new Set(), onSelected: () => undefined };

/** "Diese Woche": this week's rows of the module's course pages, as rows among the module's next dates (`ThisWeek`), named when several. */
export function ModuleWeekPlan({ code }: { code: ModuleCode }) {
  const documents = useSnapshotSelector((s) => s.documents);
  const pages = documents.coursePages.filter((page) => page.folderId === moduleFolderId(code));
  return (
    <>
      {pages.map((page, index) => (
        <ThisWeek key={index} page={page} course={pages.length > 1 ? page.courseName : undefined} among />
      ))}
    </>
  );
}

/** Whether the module's files are at the partner university: all of them (`only`, it teaches the module), perhaps some, or none. */
function partnerFiles(catalog: ProgrammeCatalog, code: ModuleCode): "only" | "perhaps" | null {
  const { partner } = planElsewhere(catalog);
  if (!partner) return null;
  if (partner.unsure) return "perhaps";
  return catalogModule(catalog, code)?.taughtAt ? "only" : null;
}

/**
 * The module's Unterlagen (module page redesign, 30.11.: the area a student comes to the page for), with nothing on it that
 * isn't needed week by week (Philip, 30.11.: "too much info on page and screen gets absurdly long"). Beside Überblick a head
 * names them (`head`) and nothing else: the total, when they were fetched and the buttons were chrome before the first file
 * ("Aktualisieren" and "Datei hinzufügen" are in the page's ⋯ menu, and pulling refreshes), and what is new says so on its
 * rows; in one column the switch above names them. A line only while there is something to act on: a refresh running, its
 * problem, or outside the university without eduVPN the short eduVPN notice. Then the module's folder as ILIAS's tree
 * (`ModuleTree`) with the student's own files as one row that opens their page. Without a login the lock card; a running module
 * without a course in ILIAS says so, and one of the partner university's where its files are (`partnerFiles`). A module that neither runs nor has a course shows only its own files: every module has its
 * folder. While files are selected for Teilen, the own files step aside: the selection is of ILIAS's files.
 * `ownRound`: counts the files added from the page's menu, so the row counts them at once. `tree`: what the tree has open and
 * the search, held by the page.
 */
export function ModuleFiles({
  code,
  running,
  today,
  head = true,
  selection = NO_SELECTION,
  ownRound = 0,
  tree,
}: {
  code: ModuleCode;
  running: boolean;
  today: IsoDate;
  head?: boolean;
  selection?: FileSelection;
  ownRound?: number;
  tree?: TreeMemory;
}) {
  const { documents, uniLogin, settings, refreshRunning, vpn, refreshProblem, lastSuccessAt } = useSnapshotSelector(
    (s) => ({
      documents: s.documents,
      uniLogin: s.connections.uniLogin,
      settings: s.settings,
      // One that started on its own shows nothing here: the line would push the files down under the student's eyes, and back up.
      refreshRunning: s.connections.refresh.running && s.connections.refresh.watched,
      // What the last one found is old news while a launch's or a return's runs (`vpnClosed`).
      vpn:
        s.connections.refresh.problem === "vpn-required" &&
        (!s.connections.refresh.running || s.connections.refresh.silent),
      refreshProblem: s.connections.refresh.problem,
      lastSuccessAt: s.connections.refresh.lastSuccessAt,
    }),
    shallowEqual,
  );
  const partner = useSnapshotSelector((s) => partnerFiles(s.study.catalog, code));
  const lock = loginLock(uniLogin);
  const contents = documents.folder(moduleFolderId(code));
  const tally = contents ? [contents.folder.fileCount, contents.folder.newCount, contents.folder.newVersionCount] : [];
  const own = useOwnFiles(
    code,
    [...tally, settings.documentStorage.active, settings.documentStorage.moving, ownRound].join(),
  );
  const ilias = contents !== null || running;
  const note = storageProblem(settings.documentStorage, deviceWord());
  const add = useAddOwnFiles(code, own.reload);
  // Outside the university without eduVPN the line says why; a refresh the student asked for shows its progress there again.
  const line = vpn ? (
    <VpnNotice scope="documents" short />
  ) : refreshRunning || refreshProblem || !lastSuccessAt ? (
    <RefreshLine />
  ) : null;
  const ownRow =
    selection.selecting || !own.files.length ? null : (
      <OwnFilesRow key="own" code={code} files={own.files.length} roomy={false} />
    );
  const folder = ilias && lock !== "none";
  return (
    <Section gap={SPACE.m}>
      {head ? (
        <FilesHead pending={Boolean(contents?.folder.pending)} />
      ) : contents?.folder.pending ? (
        <Txt variant="meta" tone="muted">
          {NOT_ALL_READ}
        </Txt>
      ) : null}
      {folder ? line : null}
      {ilias && note && lock !== "none" ? (
        <Txt variant="meta" tone="muted">
          {note}
        </Txt>
      ) : null}
      {partner && !contents ? <ElsewhereNote place="documents" /> : null}
      {ilias && lock && (contents || partner !== "only") ? (
        <LockCard
          lock={lock}
          title="Unterlagen aus ILIAS"
          text={`Mit deinem Uni-Login landen die Unterlagen deiner Kurse geordnet ${documentsLanding(deviceWord())}.`}
        />
      ) : null}
      {/* A module without a course in ILIAS and without own files (a passed one from before the app): the empty state and the way to add one. */}
      {!ilias && !own.files.length && !selection.selecting ? (
        <EmptyState
          text="Keine Unterlagen zu diesem Modul."
          action={{ label: "Datei hinzufügen", onPress: () => void add() }}
        />
      ) : null}
      {!folder ? (
        ownRow ? (
          <RowGroup>{[ownRow]}</RowGroup>
        ) : null
      ) : contents ? (
        <ModuleTree contents={contents} today={today} selection={selection} own={ownRow} memory={tree} />
      ) : (
        <>
          {partner === "only" ? null : <EmptyState text="Für dieses Modul gibt es noch keinen ILIAS-Kurs." />}
          {ownRow ? <RowGroup>{[ownRow]}</RowGroup> : null}
        </>
      )}
    </Section>
  );
}

/**
 * "Unterlagen" in the serif at an area head's size. While folders of the module aren't read yet it says so beside it, or the
 * rows read as all there are (S110, 12.11.). The total and the count of new ones are gone: the total answered no question, and
 * what is new says so on its rows (module page declutter, 30.11.; round 2: "28 neu" beside four rows and "22 weitere" didn't
 * add up). A heading like the page's other area heads (`AreaHead`), so VoiceOver's
 * headings rotor reaches it.
 */
function FilesHead({ pending }: { pending: boolean }) {
  return (
    <View style={styles.headLine} accessibilityRole="header">
      <Txt variant="area">Unterlagen</Txt>
      {pending ? (
        <Txt variant="meta" tone="muted" style={styles.flex}>
          {NOT_ALL_READ}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headLine: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  flex: { flex: 1 },
});
