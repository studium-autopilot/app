import { catalogModule } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { Swatch } from "../../ui/ModuleTag";
import { Screen } from "../../ui/Screen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { moduleFolderId } from "../documents/ModuleIlias";
import { moduleLabel, useModuleColour } from "../model/modules";
import { useRefresh } from "../model/useRefresh";
import { ModuleDetail } from "./ModuleDetail";
import { useModuleMenu } from "./useModuleMenu";

/**
 * The full name under the page's title, after the module's colour as its swatch is elsewhere: in the head, so title and name read
 * as one (review 13.11.: the name stood as far from the title as from the exam under it).
 */
function ModuleName({ code, title }: { code: string; title: string }) {
  const colourOf = useModuleColour();
  const { regular } = useLayout();
  return (
    <View style={styles.name}>
      <View style={[styles.swatch, regular ? null : styles.compactSwatch]}>
        <Swatch color={colourOf(code)} size={10} />
      </View>
      <Txt tone="muted" style={[styles.flex, regular ? null : styles.compact]}>
        {title}
      </Txt>
    </View>
  );
}

/**
 * The module's page, pushed from Studium, Prüfungen, the ≡ list, a session or a search. Its title is the code and short name,
 * its full name under it; on the title's line one ⋯ for what a student does now and then (`useModuleMenu`: selecting files,
 * adding an own one, refreshing, the status, the course in ILIAS and in Alma), "Fertig" while files are selected; pulling
 * refreshes the Unterlagen. Its areas: `ModuleDetail`.
 */
export function ModuleScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { study, documents } = useSnapshot();
  const pull = useRefresh("documents", true);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [ownRound, setOwnRound] = useState(0);
  // Across a switch of its parts the page holds its length; it lets go as the page scrolls (`ModuleParts`).
  const release = useRef<((below: number) => void) | null>(null);
  const folder = code ? documents.folder(moduleFolderId(code)) : null;
  const module = code ? catalogModule(study.catalog, code) : undefined;
  const select = (on: boolean) => {
    setSelecting(on);
    setSelected(new Set());
  };
  const menu = useModuleMenu({
    code: code ?? "",
    iliasUrl: folder?.folder.iliasUrl ?? null,
    fileCount: folder?.folder.fileCount ?? 0,
    // Every file of the module is reachable in its tree, not only those in its top folder.
    selectable: (folder?.folder.fileCount ?? 0) > 0,
    onSelect: () => select(true),
    onAdded: () => setOwnRound((round) => round + 1),
  });
  return (
    <Screen
      keyboard
      {...pull}
      onScroll={(below) => release.current?.(below)}
      head={{
        title: code ? moduleLabel(study.catalog, code) : "Modul",
        back: true,
        below: code && module ? <ModuleName code={code} title={module.title} /> : undefined,
        actions: selecting ? [{ label: "Fertig", onPress: () => select(false) }] : code ? [{ icon: "ellipsis.circle" as const, label: "Mehr", onPress: menu }] : [],
      }}
    >
      <ModuleDetail code={code ?? ""} selection={{ selecting, selected, onSelected: setSelected }} ownRound={ownRound} release={release} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  // On the name's first line (22 pt, 17 on a phone) when it wraps.
  swatch: { height: 22, justifyContent: "center" },
  compactSwatch: { height: 17 },
  flex: { flex: 1 },
  // A phone's full name at the meta size: one line under the title, not two grey lines between title and exam (review 13.11.).
  compact: { fontSize: 13, lineHeight: 17 },
});
