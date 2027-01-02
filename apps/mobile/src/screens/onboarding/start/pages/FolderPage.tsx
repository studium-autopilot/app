import { StyleSheet, View } from "react-native";
import { SPACE, Txt } from "../../../../ui";
import type { FolderPick } from "../../FolderStep";
import { folderPath, NOT_LOCAL_TEXT } from "../../folderText";
import { headTop, SIDE, titleLine, titleSize, underTitle } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";

/** What the page says about the folder, by what the phone still knows of it. */
export function folderWords(state: FolderPick["state"]): { title: string; text: string } {
  if (state?.kind === "lost")
    return {
      title: "Wo liegen deine Unterlagen?",
      text: `Nach einer Neuinstallation braucht die App den Ordner „${folderPath(state.uri)}“ noch einmal. Die Dateien darin bleiben.`,
    };
  return {
    title: "Wohin mit deinen Unterlagen?",
    text: "Wähl einen Ordner auf deinem Gerät. Andere Apps öffnen sie dort, und sie bleiben auch ohne die App.",
  };
}

/** Android only: documents go into a folder the student picks, so the sign-in that fetches them comes after it. */
export function FolderPage({
  on,
  still,
  frame,
  folder,
  onFoot,
}: {
  on: boolean;
  still: boolean;
  frame: Frame;
  folder: FolderPick | null;
  /** Where these words end on the screen. */
  onFoot: (y: number) => void;
}) {
  const { title, text } = folderWords(folder?.state ?? null);
  return (
    <View
      style={[styles.words, { top: headTop(frame) }]}
      pointerEvents="none"
      onLayout={(event) => on && onFoot(headTop(frame) + event.nativeEvent.layout.height)}
    >
      <Show on={on} still={still}>
        <Txt variant="display" style={{ fontSize: titleSize(frame), lineHeight: titleLine(frame) }}>
          {title}
        </Txt>
      </Show>
      <Show on={on} still={still} order={1} style={styles.under}>
        <Txt variant="body" style={underTitle(frame)}>
          {text}
        </Txt>
      </Show>
      {folder?.notLocal ? (
        <Show on={on} still={still} after={0} style={styles.under}>
          <View accessibilityLiveRegion="polite">
            <Txt variant="body" tone="warn">
              {NOT_LOCAL_TEXT}
            </Txt>
          </View>
        </Show>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", left: SIDE, right: SIDE, maxWidth: 560 },
  under: { marginTop: SPACE.xs },
});
