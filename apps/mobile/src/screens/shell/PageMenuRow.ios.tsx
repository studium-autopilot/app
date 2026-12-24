import { Button, HStack, RoundedRectangle, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
  background,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactElement } from "react";
import {
  BADGE_PAD,
  badgeText,
  CLEAR_COLOUR,
  concentric,
  NEWS_DOT,
  RADIUS,
  SPACE,
  TAP,
  typeset,
  useNewsColours,
  useTheme,
} from "../../ui";
import { MENU_PADDING } from "./menuHeight";
import type { MeasureModifiers } from "./useMeasuredRows.ios";

/** A module's colour in the "Module" row: three and their gaps fill the 24 pt symbol column. */
const SWATCH = 6;
/** The pages' symbol column. */
export const MENU_LEAD = 24;
/** The open page's edge: 3 pt as a selected row's, a bar inside the highlight's rounded end, `EDGE_INSET` in from it. */
const EDGE = 3;
const EDGE_HEIGHT = 20;
const EDGE_INSET = SPACE.xs;
const CLEAR = CLEAR_COLOUR;

export interface MenuRowProps {
  /** The row's name for VoiceOver (a module's with its code, as the row shows it); `text` as drawn, with the soft hyphens a narrow row needs (`rowLabel`). */
  label: string;
  text: string;
  active: boolean;
  onPress: () => void;
  /** The corner of what the list lies in: the iPad's panel or the iPhone's sheet. */
  container: number;
  /** Reports the row's height as drawn (`useMeasuredRows`). */
  measure: MeasureModifiers;
  /** Reports its label's height as drawn (`useMeasuredRows`): how many lines the row holds, and on Heute's a line of text. */
  measureText: MeasureModifiers;
  /** A row that folds others away: VoiceOver says whether they show. */
  expanded?: boolean;
  /** At the row's end, after the label. */
  trailing?: ReactElement | undefined;
  children: ReactElement | ReactElement[];
}

/** `NewsBadge` in SwiftUI. */
export function RowBadge({ news }: { news: number }) {
  const { fill, ink } = useNewsColours();
  return (
    <Text
      modifiers={[
        font({ textStyle: "footnote", weight: "semibold" }),
        monospacedDigit(),
        foregroundStyle(ink),
        padding({ horizontal: BADGE_PAD, vertical: 1 }),
        background(fill, shapes.capsule()),
      ]}
    >
      {badgeText(news)}
    </Text>
  );
}

/** `NewsDot` in SwiftUI. */
export function RowDot() {
  const { colors } = useTheme();
  return (
    <RoundedRectangle
      cornerRadius={NEWS_DOT / 2}
      modifiers={[foregroundStyle(colors.info), frame({ width: NEWS_DOT, height: NEWS_DOT })]}
    />
  );
}

/** The semester's module colours, three to a line in the pages' symbol column: the "Module" row's sign for what it folds. */
export function ModuleSwatches({ colours }: { colours: readonly string[] }) {
  const lines = [colours.slice(0, 3), colours.slice(3, 6)].filter((line) => line.length);
  return (
    <VStack alignment="leading" spacing={2} modifiers={[frame({ width: MENU_LEAD })]}>
      {lines.map((line, row) => (
        <HStack key={row} spacing={2}>
          {line.map((colour, index) => (
            <RoundedRectangle
              key={index}
              cornerRadius={RADIUS.mark}
              modifiers={[foregroundStyle(colour), frame({ width: SWATCH, height: SWATCH })]}
            />
          ))}
        </HStack>
      ))}
    </VStack>
  );
}

/**
 * The open page is highlighted as a selected row is everywhere: `accentSoft`, a 3 pt `accentText` edge at its start (here a short
 * bar inside the rounded highlight, clear on the other rows so every title keeps one left edge), the title in the accent.
 * The open page's highlight follows the curve of the panel or sheet it lies in, rounded at `container` (concentric,
 * `MENU_PADDING` in from its edges): a capsule on a 44 pt row. Rounded at 8 inside a ~30 corner it looked pinched (Philip, 18.11.).
 */
export function MenuRow({
  label,
  text,
  active,
  onPress,
  container,
  measure,
  measureText,
  expanded,
  trailing,
  children,
}: MenuRowProps) {
  const { colors } = useTheme();
  const radius = concentric(container, MENU_PADDING);
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("plain"),
        accessibilityLabel(label),
        accessibilityAddTraits(active ? ["isSelected"] : []),
        ...(expanded === undefined ? [] : [accessibilityValue(expanded ? "ausgeklappt" : "eingeklappt")]),
        ...measure,
      ]}
    >
      <HStack
        spacing={0}
        modifiers={[
          padding({ leading: EDGE_INSET, trailing: SPACE.m, vertical: SPACE.xs }),
          frame({ minHeight: TAP }),
          ...(active ? [background(colors.accentSoft, shapes.roundedRectangle({ cornerRadius: radius }))] : []),
          contentShape(shapes.rectangle()),
        ]}
      >
        <RoundedRectangle
          cornerRadius={EDGE / 2}
          modifiers={[foregroundStyle(active ? colors.accentText : CLEAR), frame({ width: EDGE, height: EDGE_HEIGHT })]}
        />
        {/* The symbol and the title SPACE.m in from the highlight's edge, as before the edge. */}
        <HStack spacing={SPACE.m} modifiers={[padding({ leading: SPACE.m - EDGE_INSET - EDGE })]}>
          {children}
          <Text
            modifiers={[
              font({ textStyle: "body", weight: active ? "semibold" : "medium" }),
              foregroundStyle(active ? colors.accentText : colors.text),
              ...measureText,
            ]}
          >
            {typeset(text)}
          </Text>
        </HStack>
        <Spacer minLength={0} />
        {trailing ? <HStack modifiers={[padding({ leading: SPACE.m })]}>{trailing}</HStack> : null}
      </HStack>
    </Button>
  );
}
