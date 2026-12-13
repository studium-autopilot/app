import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import type { FolderRow } from "../../state/documents";
import { Button } from "../../ui/Button";
import { DenseRow } from "../../ui/DenseRow";
import { count } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { Disclosure, DISCLOSURE } from "./EntryRows";
import { folderPills } from "./folderText";
import type { TreeNote } from "./treeChildren";
import { holdsNew } from "./treeModel";

/** How far each level of the tree stands in: the disclosure's width, so a child's disclosure stands under its parent's symbol. */
const INDENT = DISCLOSURE;
/** Where a level's guide line runs, from where that level's row begins: through the middle of its disclosure. */
const GUIDE_AT = 5;

/**
 * One row of the module page's tree at its level (`depth`): moved in by a step per level, with a thin guide line down each
 * level it is inside, and a leaf (a file, an ILIAS object, a link row) moved in as far as a node's disclosure, so every symbol of
 * one level stands in one column. `tinted`: something new or changed, on the soft `row` tint of `info`, until "neu" goes
 * (Philip, 06.12.: the rows with changes highlighted where they lie, no list of their own).
 */
export function TreeLine({ depth, tinted, leaf, children }: { depth: number; tinted: boolean; leaf: boolean; children: ReactNode }) {
  const theme = useTheme();
  const { colors } = theme;
  const { pad } = useLayout();
  return (
    <View style={[{ paddingLeft: depth * INDENT + (leaf ? DISCLOSURE : 0) }, tinted ? { backgroundColor: theme.tint(colors.info, "row", colors.card) } : null]}>
      {Array.from({ length: depth }, (_, level) => (
        <View key={level} style={[styles.guide, { left: pad + level * INDENT + GUIDE_AT, backgroundColor: colors.border }]} />
      ))}
      {children}
    </View>
  );
}

/**
 * What a run of sessions holds that is new, as one folder's row says it ("1 neu", "Text geändert"): a new session counts by what
 * is new in it, or as one where nothing is, as its parent counts it.
 */
export function sessionsPills(folders: readonly FolderRow[]) {
  const sum = (pick: (folder: FolderRow) => number) => folders.reduce((total, folder) => total + pick(folder), 0);
  const fresh = folders.filter((folder) => folder.change?.kind === "new" && !holdsNew(folder)).length;
  const edited = folders.some((folder) => folder.change?.kind === "description");
  return folderPills({
    newCount: sum((folder) => folder.newCount) + fresh,
    newItemCount: sum((folder) => folder.newItemCount),
    newVersionCount: sum((folder) => folder.newVersionCount),
    textChangeCount: sum((folder) => folder.textChangeCount) + (edited ? 1 : 0),
    change: null,
  } as FolderRow);
}

/** "Sitzungen", the course's sessions as one node at their place in ILIAS ("7 Sitzungen"); no `onPress` while the search holds it open. */
export function SessionsRow({ folders, open, onPress }: { folders: readonly FolderRow[]; open: boolean; onPress: (() => void) | undefined }) {
  const states = sessionsPills(folders);
  return (
    <DenseRow
      roomy={false}
      inline
      leading={<Disclosure open={open} symbol="calendar" />}
      title="Sitzungen"
      states={states}
      meta={count(folders.length, "Sitzung", "Sitzungen")}
      onPress={onPress}
      accessibilityLabel={`Sitzungen, ${count(folders.length, "Sitzung", "Sitzungen")}, ${open ? "zuklappen" : "aufklappen"}`}
    />
  );
}

/** A row that leads to a page of its own: "Alle 14 Sitzungen", "Alle 28 neuen Unterlagen". */
export function LinkRow({ title, symbol, onPress }: { title: string; symbol: "calendar" | "doc.badge.plus"; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <DenseRow
      roomy={false}
      inline
      lightTitle
      leading={<Icon name={symbol} size={ICON.row} color={colors.muted} />}
      title={title}
      end={{ kind: "chevron" }}
      onPress={onPress}
    />
  );
}

const NOTES: Readonly<Record<TreeNote, string>> = {
  unreadable: "ILIAS zeigt diesen Ordner anders als erwartet.",
  pending: "Noch nicht abgerufen, die nächste Aktualisierung holt ihn.",
  empty: "Dieser Ordner ist leer.",
};

/** Why an open folder shows nothing, or not everything: ILIAS has it all, where it can be opened. */
export function NoteRow({ note, url }: { note: TreeNote; url: string | null }) {
  const { pad } = useLayout();
  return (
    <View style={[styles.note, { paddingHorizontal: pad }]}>
      <Txt variant="meta" tone={note === "unreadable" ? "warn" : "muted"} style={styles.flex}>
        {NOTES[note]}
      </Txt>
      {url && note !== "empty" ? <Button label="In ILIAS öffnen" icon="safari" small onPress={() => void Linking.openURL(url)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  guide: { position: "absolute", top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  note: { flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingVertical: SPACE.m, minHeight: 48 },
  flex: { flex: 1 },
});
