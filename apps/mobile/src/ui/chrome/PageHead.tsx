import type { SFSymbol } from "expo-symbols";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { textScale, Txt } from "../primitives/Text";
import { displayWidth, textWidth } from "../text/textWidth";
import { displayLineHeight, PRESSED_OPACITY, SPACE, TAP, TYPE, TYPE_COMPACT } from "../tokens/theme";
import { unbreakable } from "../text/typeset";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { useTabHead } from "./tabHead";
import { pairWidth, TitlePair } from "./TitlePair";
import { useOpenedOver } from "./useOpenedOver";
import { useWayBack } from "./wayBack";

/** A button on the title's line: an SF Symbol with VoiceOver's `label`, or a word ("Auswählen"). */
export interface PageAction {
  icon?: SFSymbol;
  text?: string;
  label: string;
  onPress: () => void;
}

export interface PageHeadProps {
  title: string;
  /**
   * A chevron back at the line's start: always on a detail page (module, folder, deck, event, …), by itself on a page opened over
   * another one (`useOpenedOver`) or that the bar doesn't name (`TabHead`), never where `false`.
   */
  back?: boolean | undefined;
  /** Where the chevron leads instead of back through the history (a topic of Einstellungen back to its list in place). */
  onBack?: () => void;
  actions?: readonly PageAction[];
  /** Under the title: the page's search field, a module's full name. */
  below?: ReactNode;
  selectable?: boolean;
}

/** A phone's head line: the title's 31 pt line; the chevron and actions keep a 44 pt touch area beyond it. */
const PHONE_LINE = 32;

/**
 * A page's head in the page itself, instead of the native bar (Philip, 11.11.: "I dont like the back arrow top left it makes the
 * Page space inefficent"): the title in the display serif right under the status bar, wrapping rather than cut; on a detail
 * page a chevron back on the title's own line; the page's actions at the line's end. The edge swipe goes back as before. On a
 * phone the title is as small as still reads as the page's name (`TYPE_COMPACT.title`, 24 pt) and its line 32 pt high
 * ("Header still has empty wasted space", 11.11.); an iPad keeps the large serif and 44 pt. Where a piece of the title no break
 * divides doesn't fit between the chevron and the actions (large text sizes on a phone: "Übungsblätter" beside "Auswählen"
 * broke "Üb|ung|sbl|ätter"), the title takes a line of its own under them, as a sheet's bar does (`SheetBar`). On a phone the
 * first page of a tab two pages share has both their titles (`TitlePair`).
 */
export function PageHead({ title, back: backAsked, onBack, actions, below, selectable }: PageHeadProps) {
  const { colors } = useTheme();
  const over = useOpenedOver();
  const goBack = useWayBack();
  const tab = useTabHead();
  const back = backAsked ?? (over || tab.listed);
  const titles = over || backAsked ? null : tab.titles;
  const { regular } = useLayout();
  const { fontScale } = useWindowDimensions();
  const size = (regular ? TYPE.display : TYPE_COMPACT.title) * Math.min(fontScale, 1.5);
  // The chevron and the actions sit on the title's first line, however many lines it takes.
  const line = Math.max(regular ? TAP : PHONE_LINE, displayLineHeight(size));
  // What stands beside the title on its line, at the size `Txt` draws it: the chevron, each action at least 40 pt wide.
  const actionSize = TYPE.body * textScale("rowTitle", fontScale);
  const actionWidth = (action: PageAction) =>
    Math.max(
      ACTION_MIN,
      action.icon ? 0 : textWidth(action.text ?? action.label, "semibold", actionSize) + 2 * SPACE.xs,
    );
  // (The gap before the actions and their negative margin at the line's end cancel out.)
  const beside = (back ? BACK_WIDTH : 0) + (actions ?? []).reduce((sum, action) => sum + actionWidth(action), 0);
  const piece = Math.max(0, ...unbreakable(title).map((text) => displayWidth(text, size)));
  const [room, setRoom] = useState(Infinity);
  const under = !titles && piece > room - beside;
  // Touch areas stay 44 pt where the line is lower.
  const slop = {
    top: Math.max(0, (TAP - line) / 2),
    bottom: Math.max(0, (TAP - line) / 2),
    left: SPACE.xs,
    right: SPACE.xs,
  };
  const titleText = titles ? (
    <View style={styles.title}>
      <TitlePair titles={titles} line={line} stacked={pairWidth(titles, size) > room - beside} />
    </View>
  ) : (
    <View accessibilityRole="header" style={[styles.title, { minHeight: line, justifyContent: "center" }]}>
      <Txt variant="title" selectable={selectable}>
        {title}
      </Txt>
    </View>
  );
  return (
    <View style={styles.head}>
      <View style={styles.line} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
        {back ? (
          <Pressable
            onPress={onBack ?? goBack}
            accessibilityRole="button"
            accessibilityLabel="Zurück"
            hitSlop={{ ...slop, left: SPACE.s, right: SPACE.s }}
            style={[styles.back, { height: line }]}
          >
            <Icon name="chevron.backward" size={ICON.bar} color={colors.accentText} weight="semibold" />
          </Pressable>
        ) : null}
        {under ? <View style={styles.title} /> : titleText}
        {actions?.length ? (
          <View style={[styles.actions, { height: line }]}>
            {actions.map((action) => (
              <Pressable
                key={action.label}
                onPress={action.onPress}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                hitSlop={slop}
                style={({ pressed }) => [
                  styles.action,
                  { height: line },
                  pressed ? { opacity: PRESSED_OPACITY } : null,
                ]}
              >
                {action.icon ? (
                  <Icon name={action.icon} size={ICON.bar} color={colors.accentText} />
                ) : (
                  <Txt variant="rowTitle" tone="accentText">
                    {action.text ?? action.label}
                  </Txt>
                )}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {under ? titleText : null}
      {below}
    </View>
  );
}

/** An action's least width (`action`), and what the chevron takes of the line with the gap after it (`back`). */
const ACTION_MIN = 40;
const BACK_WIDTH = 24;

const styles = StyleSheet.create({
  head: { gap: SPACE.s },
  line: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.xs },
  back: { width: 24, marginLeft: -SPACE.xs, justifyContent: "center" },
  title: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", alignItems: "center", marginRight: -SPACE.xs },
  action: { minWidth: 40, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.xs },
});
