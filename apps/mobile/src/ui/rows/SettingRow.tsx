import type { SFSymbol } from "expo-symbols";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Switch, useWindowDimensions, View } from "react-native";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { SYMBOL_DISC } from "./Row";
import { switchNames } from "./switchNames";
import { Txt } from "../primitives/Text";
import { stateBeside } from "../text/textRoom";
import { DISABLED_OPACITY, LINE_GAP, RADIUS, SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/** The state's colour: muted, the accent when something waits for the student, warn on a problem. */
export type SettingTone = "muted" | "accent" | "warn";

/** The symbol's colour: the accent while the thing is set or on, faint while it is off or empty, warn on a problem. */
function symbolTone(active: boolean, tone: SettingTone): SettingTone {
  return tone === "warn" ? "warn" : active ? "accent" : "muted";
}

/** Diameter of the round symbol: every row's (`SYMBOL_DISC`); `MenuRow`'s symbol matches it. */
export const SETTING_SYMBOL = SYMBOL_DISC;

export interface SettingRowProps {
  symbol: SFSymbol;
  title: string;
  /** The state as one word or a short value, on the title's line. */
  state?: string;
  /** What the thing does (~40 characters) or the problem, across the row's width under the title. */
  detail?: string;
  /** The state's colour. */
  tone?: SettingTone;
  /** Set or on: the symbol in the accent; else faint. */
  active?: boolean;
  onPress?: () => void;
  /**
   * The chevron of a row that opens something (default). `"room"`: none, but its width kept, so a row that gains one later
   * keeps its state where it is (the first start's marked row in "Deine Angaben" when its step is left).
   */
  chevron?: boolean | "room";
  /** A switch instead of the state and chevron; the whole row toggles. */
  toggle?: { value: boolean; onChange: (value: boolean) => void };
  /** One of several choices, as iOS lists them: a checkmark on the chosen one instead of the chevron; pressing the row picks. */
  picked?: boolean;
  /**
   * The setting above it in its group blocks it (Philip, 18.11.: "Greyed out when you cant interact with it"): it stays in its
   * place with its choice kept, greyed as a whole as iOS greys "Zeitzone" under "Automatisch einstellen", and nothing in it
   * takes a touch. The row alone says so to VoiceOver, so a switch in it isn't dimmed a second time by its own disabled look.
   */
  disabled?: boolean;
}

export function useSettingColour(tone: SettingTone): string {
  const { colors } = useTheme();
  return tone === "accent" ? colors.accentText : tone === "warn" ? colors.warn : colors.faint;
}

/** The same symbol for a `MenuRow` (native SwiftUI) among the settings rows. */
export function useMenuSymbol(name: SFSymbol, active: boolean, tone: SettingTone = "muted") {
  const theme = useTheme();
  const color = useSettingColour(symbolTone(active, tone));
  return { name, color, tint: theme.tint(color, "soft", theme.colors.card), size: SETTING_SYMBOL };
}

/** The round symbol of a settings row: the colour on a soft tint of itself, as Obsidian's Einstellungen had it. */
export function SettingSymbol({ name, tone }: { name: SFSymbol; tone: SettingTone }) {
  const theme = useTheme();
  const colour = useSettingColour(tone);
  return (
    <View style={[styles.symbol, { backgroundColor: theme.tint(colour, "soft", theme.colors.card) }]}>
      <Icon name={name} size={ICON.symbol} color={colour} />
    </View>
  );
}

/**
 * A row of Einstellungen as in Obsidian: round symbol, title, the state on the title's line, chevron; what the thing does runs
 * under the title across the row, so it no longer squeezes into three lines beside the state ("Lädt Unterlagen, / Kalender
 * und / Stundenplan"). 44 pt without a detail, about 60 with one. Where the title and the state don't fit on one line (large text
 * sizes, `stateBeside`), the state moves under the title.
 */
export function SettingRow({
  symbol,
  title,
  state,
  detail,
  tone = "muted",
  active = true,
  onPress,
  chevron = true,
  toggle,
  picked,
  disabled = false,
}: SettingRowProps) {
  const { colors } = useTheme();
  const { largeText, pad, width, margin } = useLayout();
  const { fontScale } = useWindowDimensions();
  // The text's column, measured; until then a card across the page.
  const [column, setColumn] = useState(width - 2 * margin - 2 * pad - SETTING_SYMBOL - SPACE.m);
  const choice = picked !== undefined;
  const trailing = toggle
    ? SWITCH_WIDTH + SPACE.s
    : choice
      ? CHECK + SPACE.s
      : (onPress && chevron) || chevron === "room"
        ? CHEVRON + SPACE.s
        : 0;
  const under = Boolean(state) && (largeText || !stateBeside(title, state ?? "", column - trailing, fontScale));
  const stateColour = tone === "accent" ? "accentText" : tone === "warn" ? "warn" : "muted";
  const stateView = state ? (
    <Txt variant="body" tone={stateColour} style={under ? null : styles.state}>
      {state}
    </Txt>
  ) : null;
  const press = toggle ? () => toggle.onChange(!toggle.value) : onPress;
  const names = toggle ? switchNames(Platform.OS === "web", title, detail) : {};
  return (
    <Pressable
      onPress={press}
      disabled={!press || disabled}
      accessibilityLabel={names.row}
      accessibilityRole={toggle ? "switch" : choice ? "radio" : press ? "button" : undefined}
      accessibilityState={
        toggle
          ? { checked: toggle.value, disabled }
          : choice
            ? { checked: picked, disabled }
            : disabled
              ? { disabled }
              : undefined
      }
      pointerEvents={disabled ? "none" : "auto"}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: pad },
        pressed && !toggle ? { backgroundColor: colors.surface2 } : null,
        disabled ? styles.blocked : null,
      ]}
    >
      <SettingSymbol name={symbol} tone={symbolTone(active, tone)} />
      <View style={styles.body} onLayout={(e) => setColumn(e.nativeEvent.layout.width)}>
        <View style={styles.line}>
          <Txt variant="rowTitle" style={styles.title}>
            {title}
          </Txt>
          {under ? null : stateView}
          {toggle ? (
            <Switch
              value={toggle.value}
              onValueChange={toggle.onChange}
              disabled={disabled}
              accessibilityLabel={names.switch}
              // The row is the switch for VoiceOver and TalkBack (`switchNames`); only the web's checkbox is reached on its own.
              {...(Platform.OS === "web" ? {} : { accessible: false, importantForAccessibility: "no" as const })}
              trackColor={{ true: colors.switchOn, false: colors.border }}
            />
          ) : null}
          {choice ? (
            <View style={styles.check}>
              {picked ? <Icon name="checkmark" size={CHECK} color={colors.accentText} weight="semibold" /> : null}
            </View>
          ) : onPress && chevron && !toggle ? (
            <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
          ) : chevron === "room" ? (
            <View style={styles.chevronRoom} />
          ) : null}
        </View>
        {under ? stateView : null}
        {detail ? (
          <Txt variant="meta" tone={tone === "warn" ? "warn" : "muted"}>
            {detail}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The chevron's, the checkmark's and iOS's switch's widths at the end of the title's line. */
const CHEVRON = ICON.chevron;
const CHECK = ICON.row;
const SWITCH_WIDTH = 51;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.s },
  symbol: {
    width: SETTING_SYMBOL,
    height: SETTING_SYMBOL,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: LINE_GAP, minHeight: SETTING_SYMBOL, justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: SETTING_SYMBOL },
  title: { flexShrink: 1, flexGrow: 1 },
  state: { flexShrink: 0, maxWidth: "60%", textAlign: "right" },
  // iOS's greyed rows: the text about as light as its tertiary label.
  blocked: { opacity: DISABLED_OPACITY },
  // The unchosen rows keep the checkmark's room, so the titles of a list of choices end alike.
  check: { width: CHECK, alignItems: "center" },
  chevronRoom: { width: CHEVRON },
});
