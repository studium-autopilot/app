import * as Haptics from "expo-haptics";
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { PRESSED_OPACITY, SPACE, Txt } from "../../../../ui";
import type { ListInput } from "../ground/scene";
import { KEY, KeyBody } from "../parts/Key";
import { barPlace, SIDE } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";
import type { NameItem } from "../world/names";

/** As wide as the keys on the ground get. */
const WIDEST = 620;

/**
 * The list as keys on an ordinary page: in the Windows app, where nothing is drawn live, and on a phone for whoever is here before
 * the ground is. It says and does the same as the keys on the ground.
 */
export function ProgrammeList({ list, frame, still }: { list: ListInput; frame: Frame; still: boolean }) {
  const { on, page, items, note, onChoose } = list;
  return (
    <Show on={on} still={still} order={2} style={[styles.page, { top: frame.names - SPACE.m }]}>
      <ScrollView
        key={page}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.rows, { paddingBottom: barPlace(frame).bottom + KEY + SPACE.xl }]}
      >
        {items.map((item) =>
          item.kind === "label" ? (
            <View key={item.key} style={styles.label} accessibilityRole="header">
              <Txt variant="meta" tone="muted" weight="semibold">
                {item.name}
              </Txt>
            </View>
          ) : (
            <ListKey
              key={item.key}
              item={item}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                Keyboard.dismiss();
                onChoose(item.key, null);
              }}
            />
          ),
        )}
        {note ? (
          <Txt variant="body" tone="muted" style={styles.note}>
            {note}
          </Txt>
        ) : null}
      </ScrollView>
    </Show>
  );
}

function ListKey({ item, onPress }: { item: Exclude<NameItem, { kind: "label" }> | NameItem; onPress: () => void }) {
  const { degree, meta } = item.kind === "name" ? item : { degree: null, meta: null };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[degree, item.name].filter(Boolean).join(" ") + (meta ? `, ${meta}` : "")}
      style={({ pressed }) => (pressed ? styles.pressed : null)}
    >
      <KeyBody tone="plain">
        <View style={styles.key}>
          <View style={styles.name}>
            <Txt variant="rowTitle">{item.name}</Txt>
            {meta ? (
              <Txt variant="meta" tone="muted">
                {meta}
              </Txt>
            ) : null}
          </View>
          {degree ? (
            <Txt variant="meta" tone="muted">
              {degree}
            </Txt>
          ) : null}
        </View>
      </KeyBody>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { position: "absolute", left: 0, right: 0, bottom: 0 },
  rows: {
    ...{ gap: SPACE.s, paddingTop: SPACE.m, paddingHorizontal: SIDE - SPACE.s },
    ...{ width: "100%", maxWidth: WIDEST + 2 * SIDE, alignSelf: "flex-start" },
  },
  label: { marginTop: SPACE.m, marginLeft: SPACE.s },
  note: { marginTop: SPACE.s, marginHorizontal: SPACE.s },
  key: {
    ...{ flexDirection: "row", alignItems: "center", gap: SPACE.m },
    ...{ minHeight: KEY, paddingHorizontal: 18, paddingVertical: SPACE.s },
  },
  name: { flex: 1 },
  pressed: { opacity: PRESSED_OPACITY },
});
