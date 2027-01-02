import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BareField, Icon, ICON, SPACE, Txt, useTheme, type FieldRef } from "../../../../ui";
import { KeyBody } from "../parts/Key";
import { FIELD, headTop, SIDE, titleLine, titleSize } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";

export interface SearchHeadProps {
  on: boolean;
  /** Made before it is shown. */
  early: boolean;
  still: boolean;
  frame: Frame;
  title: string;
  placeholder: string;
  /** Why this is asked although the student signed in: Alma didn't say it. */
  note: string | null;
  query: string;
  onQuery: (text: string) => void;
}

/** The question over a list, and the field that searches it. */
export function SearchHead({ on, early, still, frame, title, placeholder, note, query, onQuery }: SearchHeadProps) {
  const { colors } = useTheme();
  // The field keeps its text itself and only says it: written back by a page that is busy with the list, an older text took the
  // place of a newer one, and "econ" typed fast was "e".
  const field = useRef<FieldRef>(null);
  useEffect(() => {
    if (query === "") field.current?.clear();
  }, [query]);
  return (
    <View style={[styles.head, { top: headTop(frame) }]} pointerEvents="box-none">
      <Show key={title} on={on} early={early} still={still} order={0} style={styles.words}>
        <Txt variant="display" fit={0.8} style={{ fontSize: titleSize(frame), lineHeight: titleLine(frame) }}>
          {title}
        </Txt>
      </Show>
      {note ? (
        <Show on={on} still={still} order={1} style={styles.words}>
          <Txt variant="meta" tone="muted">
            {note}
          </Txt>
        </Show>
      ) : null}
      <Show on={on} early={early} still={still} order={1} style={styles.field}>
        <KeyBody tone="plain" rise={3.5}>
          <View style={styles.row}>
            <Icon name="magnifyingglass" size={ICON.row} color={colors.muted} weight="medium" />
            <View style={styles.input}>
              <BareField
                ref={field}
                name={placeholder}
                height={FIELD}
                flush
                defaultValue={query}
                onChangeText={onQuery}
                editable={on}
                autoCorrect={false}
                autoCapitalize="none"
                spellCheck={false}
                returnKeyType="search"
              />
            </View>
            {query === "" ? null : (
              <Pressable
                onPress={() => onQuery("")}
                hitSlop={14}
                accessibilityRole="button"
                accessibilityLabel="Suche leeren"
              >
                <Icon name="xmark.circle.fill" size={ICON.row} color={colors.faint} />
              </Pressable>
            )}
          </View>
        </KeyBody>
      </Show>
    </View>
  );
}

const styles = StyleSheet.create({
  // The field is a key of the ground's: it stands out to both sides of the words by as much as its own text stands in.
  head: { position: "absolute", left: SIDE - SPACE.s, right: SIDE - SPACE.s, maxWidth: 760 },
  words: { marginHorizontal: SPACE.s },
  field: { marginTop: SPACE.s },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.s, height: FIELD, paddingHorizontal: 14 },
  input: { flex: 1 },
});
