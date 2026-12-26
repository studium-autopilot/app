import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { Icon, ICON, RADIUS, SPACE, TYPE, Txt, useLayout, useTheme } from "../../../ui";
import type { Choice, ChoiceGroup } from "./programmes";
import { OWN_FOCUS } from "./pageParts";
import { usePageMoves } from "./useFollow";

/**
 * The slate page's one control: a slab to tap. Chosen it turns to paper, the same paper the page opens to at the end. `size`:
 * `fit` is as wide as its words (several side by side), else it takes its place's width.
 */
export function Slab({
  choice,
  many = false,
  fit = false,
  center = false,
  disabled = false,
}: {
  choice: Choice;
  many?: boolean;
  fit?: boolean;
  center?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { title, meta, picked, onPress } = choice;
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole={many ? "checkbox" : "radio"}
      accessibilityState={many ? { checked: picked, disabled } : { selected: picked, disabled }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.slab,
        fit ? styles.fit : null,
        { backgroundColor: picked ? colors.selection : pressed ? colors.surface2 : colors.card },
      ]}
    >
      <View style={fit ? styles.wordsFit : styles.words}>
        <Txt
          variant={fit ? "denseTitle" : "title500"}
          tone={picked ? "onSelection" : "text"}
          center={center}
          tabular={center}
        >
          {title}
        </Txt>
        {meta ? (
          <Txt variant="meta" tone={picked ? "onSelection" : "muted"} center={center}>
            {meta}
          </Txt>
        ) : null}
      </View>
      {picked && !center && !fit ? (
        <Icon name="checkmark" size={ICON.row} color={colors.onSelection} weight="semibold" />
      ) : null}
    </Pressable>
  );
}

/** Slabs under each other, on an iPad two and two. `across`: how many side by side on a phone. */
export function SlabGrid({ children, across = 1 }: { children: ReactNode[]; across?: 1 | 2 }) {
  const { regular, largeText } = useLayout();
  const columns = largeText ? 1 : regular ? 2 : across;
  const rows = Array.from({ length: Math.ceil(children.length / columns) }, (_, i) =>
    Array.from({ length: columns }, (__, j) => children[i * columns + j] ?? null),
  );
  return (
    <View style={styles.grid}>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((cell, j) => (
            <View key={j} style={styles.cell}>
              {cell}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Caption({ children }: { children: string }) {
  return (
    <Txt variant="meta" tone="muted" weight="semibold">
      {children}
    </Txt>
  );
}

export function SlabGroups({ groups }: { groups: readonly ChoiceGroup[] }) {
  return (
    <View style={styles.groups}>
      {groups.map((group) => (
        <View key={group.key} style={styles.grid}>
          {group.label ? <Caption>{group.label}</Caption> : null}
          <SlabGrid>
            {group.choices.map((choice) => (
              <Slab key={choice.key} choice={choice} />
            ))}
          </SlabGrid>
        </View>
      ))}
    </View>
  );
}

/** A slab that says what is set, its name in small over it as a field's; with `onPress` its choices open under it. */
export function SlabValue({
  label,
  value,
  open = false,
  leads = false,
  onPress,
}: {
  label: string;
  value: string;
  open?: boolean;
  /** It leads to another page instead of opening. */
  leads?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={leads ? {} : { expanded: open }}
      style={({ pressed }) => [
        styles.slab,
        styles.field,
        { backgroundColor: pressed ? colors.surface2 : colors.card, borderColor: colors.card },
      ]}
    >
      <View style={styles.words}>
        <Txt variant="small" tone="muted">
          {label}
        </Txt>
        <Txt variant="body">{value}</Txt>
      </View>
      {onPress ? (
        <Icon
          name={leads ? "chevron.right" : open ? "chevron.up" : "chevron.down"}
          size={ICON.symbol}
          color={colors.muted}
          weight="semibold"
        />
      ) : null}
    </Pressable>
  );
}

/** A slab to write on: its name in small over what the student types. `search`: the magnifier instead, and a way to empty it. */
export function SlabField({
  label,
  problem,
  search = false,
  ...input
}: { label: string; problem?: string | null; search?: boolean } & Omit<TextInputProps, "style">) {
  const { colors, scheme } = useTheme();
  const { follow } = usePageMoves();
  const [on, setOn] = useState(false);
  return (
    <View style={styles.grid}>
      <View
        style={[
          styles.slab,
          styles.field,
          { backgroundColor: colors.card, borderColor: problem ? colors.warn : on ? colors.accentText : colors.card },
        ]}
      >
        {search ? <Icon name="magnifyingglass" size={ICON.row} color={colors.muted} /> : null}
        <View style={styles.words}>
          {search ? null : (
            <Txt variant="small" tone="muted">
              {label}
            </Txt>
          )}
          <TextInput
            {...input}
            {...OWN_FOCUS}
            accessibilityLabel={input.accessibilityLabel ?? label}
            keyboardAppearance={scheme}
            placeholderTextColor={search ? colors.muted : colors.faint}
            selectionColor={colors.accentText}
            maxFontSizeMultiplier={2}
            onFocus={() => {
              setOn(true);
              follow();
            }}
            onBlur={() => setOn(false)}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
        {search && input.value ? (
          <Pressable
            onPress={() => input.onChangeText?.("")}
            accessibilityRole="button"
            accessibilityLabel="Suche leeren"
            hitSlop={SPACE.m}
          >
            <Icon name="xmark.circle.fill" size={ICON.row} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {problem ? (
        <Txt variant="meta" tone="warn">
          {problem}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slab: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    minHeight: 54,
    borderRadius: RADIUS.flashcard,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
    flexGrow: 1,
  },
  fit: { maxWidth: "100%", minHeight: 44, flexGrow: 0, paddingHorizontal: SPACE.m, justifyContent: "center" },
  words: { flex: 1, minWidth: 0, gap: 1 },
  wordsFit: { flexShrink: 1 },
  field: { borderWidth: 1.5, minHeight: 60 },
  input: { fontSize: TYPE.body, minHeight: 26, padding: 0 },
  grid: { gap: SPACE.s },
  row: { flexDirection: "row", gap: SPACE.s },
  cell: { flex: 1, minWidth: 0 },
  groups: { gap: SPACE.xl },
});
