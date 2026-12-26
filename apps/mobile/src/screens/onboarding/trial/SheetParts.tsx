import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import {
  DISPLAY_FONT,
  displayLineHeight,
  Icon,
  ICON,
  SPACE,
  Txt,
  useLayout,
  useTheme,
  type TextTone,
} from "../../../ui";
import type { Choice, ChoiceGroup } from "./programmes";
import { OWN_FOCUS } from "./pageParts";
import { usePageMoves } from "./useFollow";

/** An answer's size: the student's own words are the largest thing after the question. */
const ANSWER = { phone: 21, regular: 26 } as const;

function useAnswerSize() {
  const { regular } = useLayout();
  return regular ? ANSWER.regular : ANSWER.phone;
}

function Answer({ children, tone = "text" }: { children: string; tone?: TextTone }) {
  const size = useAnswerSize();
  return (
    <Txt variant="metric" tone={tone} hyphens={false} style={{ fontSize: size, lineHeight: displayLineHeight(size) }}>
      {children}
    </Txt>
  );
}

function Rule({ strong = false }: { strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.rule,
        strong ? { height: 2, backgroundColor: colors.accentText } : { backgroundColor: colors.borderStrong },
      ]}
    />
  );
}

/**
 * The sheet's one line: what is asked in small, the answer in the serif, ruled off. With `onPress` its choices unfold right under
 * it, in the page; without, it only says something.
 */
export function Line({
  label,
  value,
  placeholder,
  note,
  open = false,
  onPress,
  mark = null,
  children,
}: {
  label?: string | null;
  value?: string | null;
  /** In place of an answer. */
  placeholder?: string;
  /** Beside the answer: what it means today. */
  note?: string | null;
  open?: boolean;
  onPress?: () => void;
  /** A picture of what the line says, at its end. */
  mark?: ReactNode;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={styles.line}>
      <View style={styles.grow}>
        {label ? (
          <Txt variant="meta" tone={open ? "accentText" : "muted"} weight={open ? "semibold" : "regular"}>
            {label}
          </Txt>
        ) : null}
        <Answer tone={value ? "text" : "muted"}>{value ?? placeholder ?? ""}</Answer>
        {note ? (
          <Txt variant="meta" tone="muted">
            {note}
          </Txt>
        ) : null}
      </View>
      {mark}
      {onPress ? (
        <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.symbol} color={colors.muted} weight="semibold" />
      ) : null}
    </View>
  );
  return (
    <View>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => (pressed ? { backgroundColor: colors.surface2 } : null)}
        >
          {content}
        </Pressable>
      ) : (
        content
      )}
      {open ? <View style={styles.inside}>{children}</View> : null}
      <Rule strong={open} />
    </View>
  );
}

/** One of a line's choices. `many`: several may be on. `half`: two stand side by side. */
export function SheetChoice({
  choice,
  many = false,
  half = false,
}: {
  choice: Choice;
  many?: boolean;
  half?: boolean;
}) {
  const { colors } = useTheme();
  const { title, meta, picked, onPress } = choice;
  return (
    <Pressable
      accessibilityRole={many ? "checkbox" : "radio"}
      accessibilityState={many ? { checked: picked } : { selected: picked }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.choice,
        half ? styles.half : null,
        pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
    >
      <View style={styles.tick}>
        {many ? (
          // Square where several may be chosen, round where one is.
          <View
            style={[
              styles.box,
              picked
                ? { backgroundColor: colors.accentText, borderColor: colors.accentText }
                : { borderColor: colors.borderStrong },
            ]}
          >
            {picked ? <Icon name="checkmark" size={ICON.symbol} color={colors.bg} weight="semibold" /> : null}
          </View>
        ) : (
          <Icon
            name={picked ? "checkmark.circle.fill" : "circle"}
            size={ICON.bar}
            color={picked ? colors.accentText : colors.borderStrong}
          />
        )}
      </View>
      <View style={styles.grow}>
        <Txt variant={picked ? "rowTitle" : "body"} tabular={half}>
          {title}
        </Txt>
        {meta ? (
          <Txt variant="meta" tone="muted">
            {meta}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

export function SheetGroups({ groups }: { groups: readonly ChoiceGroup[] }) {
  return (
    <View style={styles.groups}>
      {groups.map((group) => (
        <View key={group.key}>
          {group.label ? (
            <Txt variant="label" tone="muted" style={styles.caption}>
              {group.label}
            </Txt>
          ) : null}
          {group.choices.map((choice) => (
            <SheetChoice key={choice.key} choice={choice} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A line the student writes on. `search`: the magnifier in place of a label, and a way to empty it. */
export function WriteLine({
  label,
  problem,
  search = false,
  ...input
}: { label: string; problem?: string | null; search?: boolean } & Omit<TextInputProps, "style">) {
  const { colors, scheme } = useTheme();
  const { follow } = usePageMoves();
  const [on, setOn] = useState(false);
  const size = useAnswerSize();
  // The system's own bullets: the serif draws none.
  const font = input.secureTextEntry ? null : { fontFamily: DISPLAY_FONT };
  return (
    <View>
      <View style={styles.write}>
        {search ? null : (
          <Txt variant="meta" tone={on ? "accentText" : "muted"} weight={on ? "semibold" : "regular"}>
            {label}
          </Txt>
        )}
        <View style={styles.search}>
          {search ? <Icon name="magnifyingglass" size={ICON.bar} color={colors.muted} /> : null}
          <TextInput
            {...input}
            {...OWN_FOCUS}
            accessibilityLabel={input.accessibilityLabel ?? label}
            keyboardAppearance={scheme}
            placeholderTextColor={search ? colors.muted : colors.faint}
            selectionColor={colors.accentText}
            maxFontSizeMultiplier={1.5}
            onFocus={() => {
              setOn(true);
              follow();
            }}
            onBlur={() => setOn(false)}
            style={[styles.input, font, { fontSize: size, color: colors.text }]}
          />
          {search && input.value ? (
            <Pressable
              onPress={() => input.onChangeText?.("")}
              accessibilityRole="button"
              accessibilityLabel="Suche leeren"
              hitSlop={SPACE.m}
            >
              <Icon name="xmark.circle.fill" size={ICON.row} color={colors.faint} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <Rule strong={on} />
      {problem ? (
        <Txt variant="meta" tone="warn" style={styles.problem}>
          {problem}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingVertical: SPACE.m, minHeight: 64 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  rule: { height: 1 },
  inside: { paddingBottom: SPACE.m },
  groups: { gap: SPACE.l },
  caption: { paddingVertical: SPACE.xs },
  choice: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: 46, paddingVertical: SPACE.s },
  half: { width: "50%" },
  tick: { width: 20, alignItems: "center" },
  box: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  write: { paddingTop: SPACE.m, paddingBottom: SPACE.xs, gap: 0 },
  search: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: 40 },
  input: { flex: 1, minHeight: 40, paddingVertical: SPACE.xs, paddingHorizontal: 0 },
  problem: { paddingTop: SPACE.s },
});
