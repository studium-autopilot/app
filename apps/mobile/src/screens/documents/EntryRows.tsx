import type { IsoDate } from "@studium-autopilot/core";
import { Linking, StyleSheet, View } from "react-native";
import type { ChangeInfo, FolderRow, ItemEntry } from "../../state/documents";
import { useActions } from "../../state/store";
import { DenseRow } from "../../ui/DenseRow";
import { Icon } from "../../ui/Icon";
import { itemTypeLabel } from "../../ui/labels";
import { Txt } from "../../ui/Text";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import { DiffText } from "./DiffText";
import { changePills, folderLine, folderPills, itemMeta, itemSymbol, looseTitle } from "./folderText";

/** What ILIAS writes under a row, or, when it was edited, the edit itself. */
function Note({ text, change }: { text: string; change?: ChangeInfo | null }) {
  const edit = change?.kind === "description" ? change.units[0] : undefined;
  if (edit) return <DiffText parts={edit.parts} variant="small" />;
  return text ? (
    <Txt variant="small" tone="muted">
      {text}
    </Txt>
  ) : null;
}

export interface FolderEntryRowProps {
  folder: FolderRow;
  today: IsoDate;
  /** Instead of ILIAS's name (a course with its module's code). */
  title?: string;
  selected?: boolean;
  /** The tap shows the folder next to the list: no chevron, nothing opens. */
  picks?: boolean;
  /**
   * Inside a folder's list: a folder without files says nothing beside its name, where the row's symbol says what it is
   * ("keine Unterlagen" six times on S110 said nothing, review 13.11.), unless it isn't read yet; Studium's list of courses keeps it.
   */
  inList?: boolean;
  /** 17 pt titles on an iPad (`DenseRow roomy`); the module page sets its documents at the rows' 15 pt, under its dates. */
  roomy?: boolean;
  /**
   * What is new or edited in it, as coloured words and the edit under it. Off on Studium, a page for planning (Philip, 05.12.):
   * there the row says what the course holds; Heute, Unterlagen and the module's page say what is new.
   */
  news?: boolean;
  /** A node of the module page's tree, open or closed: the disclosure in front, and the tap opens it in place. */
  open?: boolean;
  /**
   * The title may break after its "·" at every text size (`looseTitle`): a node a level in has less room, and "Sitzung 6 ·
   * Optimierung" as one unit broke inside the word at 320 pt and ×1.35 (fit sweep, 06.12.).
   */
  loose?: boolean;
  /** None for a node the search holds open: it doesn't close, and VoiceOver offers nothing to do. */
  onPress: (() => void) | undefined;
  accessibilityLabel?: string;
}

/**
 * In front of a tree's node: the disclosure, pointing right while closed and down while open (as the Files app's list), then
 * what the node is.
 */
export function Disclosure({ open, symbol }: { open: boolean; symbol: "folder" | "calendar" }) {
  const { colors } = useTheme();
  return (
    <View style={styles.disclosure}>
      <View style={styles.chevron}>
        <Icon name={open ? "chevron.down" : "chevron.right"} size={11} color={colors.faint} weight="semibold" />
      </View>
      <Icon name={symbol} size={16} color={colors.muted} />
    </View>
  );
}

/** How far a tree's node puts its symbol in, the disclosure's width and gap: a file's row moves its symbol in as far. */
export const DISCLOSURE = 18;

/**
 * A folder, led by its symbol, with its count or state, what ILIAS writes under it, and muted and lower when it is empty. In a
 * folder's list (`inList`) its name is semibold beside the files' regular weight: the folders are where a student goes on to
 * the sheets and slides (module page declutter, round 3); in Studium's list of courses it stays regular, under the modules. A session folder reads like the timetable: "Sitzung 1 · Vektoren und Matrizen" with "Mo 12.10. · 10:15–11:45".
 */
export function FolderEntryRow({ folder, today, title, selected = false, picks = false, inList = false, roomy = true, news = true, open, loose = false, onPress, accessibilityLabel }: FolderEntryRowProps) {
  const { colors } = useTheme();
  const { largeText } = useLayout();
  const line = folderLine(folder, today);
  const quiet = !folder.session && !folder.empty && !folder.unreadable && !folder.pending && folder.fileCount === 0;
  const meta = inList && quiet ? undefined : line.meta;
  const shown = title ?? (largeText || loose ? looseTitle(line.title) : line.title);
  const node = open !== undefined;
  return (
    <DenseRow
      roomy={roomy}
      inline
      lightTitle={!inList}
      leading={node ? <Disclosure open={open} symbol="folder" /> : <Icon name="folder" size={16} color={colors.muted} />}
      title={shown}
      states={news ? folderPills(folder) : undefined}
      meta={meta}
      metaTone={folder.unreadable ? "warn" : "muted"}
      below={<Note text={folder.description} change={news ? folder.change : null} />}
      dimmed={folder.empty && (!news || folder.change === null)}
      end={picks || node ? undefined : { kind: "chevron" }}
      selected={selected}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? (node ? `${shown}, Ordner, ${open ? "zuklappen" : "aufklappen"}` : undefined)}
    />
  );
}

/**
 * Something the app can't show itself, its name in the regular weight as a file's: its type and properties, the description, and a tap that opens it in ILIAS. Opening it
 * sees its news. `kindNamed`: under a label that names its kind ("Gruppen"), the row doesn't say "Gruppe" again.
 */
export function ItemRow({ item, roomy = true, kindNamed = false }: { item: ItemEntry; roomy?: boolean; kindNamed?: boolean }) {
  const { colors } = useTheme();
  const { today } = useNow();
  const { markChangesSeen } = useActions();
  const url = item.iliasUrl;
  const change = item.change;
  return (
    <DenseRow
      roomy={roomy}
      inline
      lightTitle
      leading={<Icon name={itemSymbol(item.type)} size={16} color={colors.muted} />}
      title={item.title}
      states={changePills(change)}
      meta={itemMeta(item, today, !kindNamed) || undefined}
      below={<Note text={item.description} change={change} />}
      end={url ? { kind: "safari" } : undefined}
      onPress={
        url
          ? () => {
              if (change) void markChangesSeen([change.id]);
              void Linking.openURL(url);
            }
          : change
            ? // ILIAS lists it without a link: the tap is how its "neu" is seen, where nothing else can open it.
              () => void markChangesSeen([change.id])
            : undefined
      }
      accessibilityLabel={url ? `${item.title}, ${itemTypeLabel(item.type)}, in ILIAS öffnen` : undefined}
    />
  );
}

const styles = StyleSheet.create({
  disclosure: { flexDirection: "row", alignItems: "center" },
  chevron: { width: DISCLOSURE, alignItems: "flex-start" },
});
