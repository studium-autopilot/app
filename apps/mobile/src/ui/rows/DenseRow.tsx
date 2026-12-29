import type { IsoDate } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { memo, type ReactElement, type ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { endAction, endState, rowActions, type RowAction } from "./endAction";
import { breakJoints, dayMonth, keepParts, partRuns, weekdayShort, type Part } from "../text/format";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { TONE_TEXT, type Tone } from "../text/labels";
import { textScale, Txt, type TextTone } from "../primitives/Text";

import { grownWidth } from "../text/textRoom";
import { typeset } from "../text/typeset";
import { SPACE, TYPE, TYPE_COMPACT } from "../tokens/theme";
import { useLineRoom } from "../text/useLineRoom";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/**
 * A state ("geschätzt", "angemeldet") as a coloured word in the meta line, in the tone a pill would have; `ink` for a fact in
 * the text colour beside a coloured one (Mensa's "Schwein, Rind" beside "vegan"), so the two differ by brightness too.
 */
import { denseRowStyles as styles, EndView } from "./DenseRowEnd";

export interface RowState {
  label: string;
  tone?: Tone | "ink";
}

export type DenseRowEnd =
  | { kind: "chevron" }
  /** Opens in place (a folded run, a page section). */
  | { kind: "disclosure"; open: boolean }
  /** Opens in ILIAS, or another page in the browser. */
  | { kind: "safari" }
  /** Opens the place in the platform's maps (`mapsUrl`). */
  | { kind: "maps" }
  /**
   * Ticking (a chapter, a to-do; `label` names the action) or, without a label, picking the row for "Auswählen". Without
   * `onToggle` a state the student can't change here (a registration read from Alma): drawn the same, not a control.
   */
  | { kind: "check"; checked: boolean; onToggle?: () => void; label?: string }
  /** Picking the row for an action ("Auswählen"): the check circle in the accent, not done's green. */
  | { kind: "select"; checked: boolean; onToggle: () => void; label?: string };

export interface DenseRowProps {
  title: string;
  /** Lines the title may take; only where the row opens the same text in full. Never cut by default. */
  titleLines?: number;
  strike?: boolean;
  /** A row that holds nothing (an empty folder, a folded run): muted title. */
  dimmed?: boolean;
  /** Picked for an action: `accentSoft`, a 3 pt accent edge, the title in the accent. */
  selected?: boolean;
  /** Already seen (a read mail): the title in the regular weight, so the unseen rows stand out by weight, as in Mail. */
  seen?: boolean;
  /** A container's row (a folder): the title in the regular weight, so what it holds, files and dates, leads by weight. */
  lightTitle?: boolean;
  /** Coloured words before the meta, instead of pills on a line of their own. */
  states?: readonly RowState[];
  meta?: string;
  metaTone?: TextTone;
  /** Lines the states and meta may take; only where the row opens them in full. Never cut by default. */
  metaLines?: number;
  /**
   * A slim date block in front: weekday over "11.11.", in `color` on its tint, framed where the tint can't say the colour
   * (`softFrame`); on `fill` where the row stands on that tint already (the next thing's card for a close deadline), so it
   * stays a block.
   */
  date?: { date: IsoDate; color: string; fill?: string };
  /** A slim block in front: a module's code in its colour, or a symbol on a round disc. */
  block?: { code: string; color: string } | { symbol: SFSymbol; color: string };
  /** Anything else in front (a kind symbol), 44 pt wide at most. */
  leading?: ReactNode;
  /** A short value at the right end ("6 ECTS", "2,3"). */
  value?: string;
  /**
   * A short fact at the end of the title's own line, in the meta's size (a mail's time, where Mail puts it), or a mark of its own
   * (Kontakte's opening times, green while an office is open).
   */
  aside?: string | ReactElement;
  end?: DenseRowEnd;
  /** Under the meta line, in the text's column: a bar, what ILIAS writes under an entry, a search snippet. */
  below?: ReactNode;
  /** On the right of the text, at its own width: a wide list's button (where to register, on Termine). */
  trailing?: ReactNode;
  /** Reading lists: in a column at least 560 pt wide the meta sits on the right, one line with the title where it fits. */
  inline?: boolean;
  /** A size larger on an iPad (17 pt titles, 52 pt): the document lists, read there like Obsidian's file lists. */
  roomy?: boolean;
  /**
   * The one next thing of a page, in a card of its own (a module page's first date, `ModuleNext`): two steps larger (a 20 pt
   * title, 18 on a phone; the meta at 15 pt in the text colour; a 60 pt date block), so it leads what follows.
   */
  lead?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** What a swipe or a long press does, for VoiceOver's and TalkBack's actions on a row that can be pressed. */
  actions?: readonly RowAction[] | undefined;
  accessibilityLabel?: string;
}

/** A block's width at the default text size (`grownWidth`), and the lead row's. A row without a block can keep its place. */
export const BLOCK = 44;
const LEAD_BLOCK = 60;
/** Between a row's block and its text, as `Row`'s; the other neighbours (text, value, end) keep `SPACE.s`, so the text keeps its room. */
const ROW_GAP = SPACE.m;
/** A lead row's meta size (`leadMeta`): a dense row's title size. */
const LEAD_META = TYPE.dense;

/**
 * Whether a lead row's date block stands over its title, at the start of the text's column: on a phone at the accessibility
 * sizes. Beside it, the block grown to 96 pt left the title less room than "Vorlesung" or "Übungsblatt" take at twice the size,
 * and they broke inside (text-fit sweep of 01.12., 320–372 pt); over it, the title has the row's width.
 */
export function leadStacks(layout: { regular: boolean; largeText: boolean }): boolean {
  return layout.largeText && !layout.regular;
}

/** Where a lead row's text begins, from the row's edge: what stands under its title lines up with it (`ModuleNext`'s way in). */
export function leadTextStart(pad: number, fontScale: number, stacked = false): number {
  return stacked ? pad : pad + grownWidth(LEAD_BLOCK, fontScale) + ROW_GAP;
}

/** Narrower columns (a phone) put the meta line under the title. */
const INLINE_MIN = 560;

/**
 * The app's list row, about 48 pt (66 with a two-line title), on every screen that lists things: an optional slim block in
 * front (a date, a module's code, a symbol), the title in 15 pt, then one meta line that holds the states as coloured words
 * ("geschätzt · in 4 Tagen · 12:00 · B110"; in a wide row the states follow the title), an optional bar or text under it, and
 * at the right a value, a chevron, a check, "opens here", "opens in ILIAS" (or the browser) or "opens in Maps". The page's
 * `pad` at both ends. The meta line breaks only between its parts (`keepParts`). Memoised: a long list (Termine, a module's
 * documents) redrew every row on each minute's tick although none had changed.
 */
export const DenseRow = memo(function DenseRow({
  title,
  titleLines,
  strike,
  dimmed,
  selected,
  seen,
  lightTitle,
  states,
  meta,
  metaTone = "muted",
  metaLines,
  date,
  block,
  leading,
  value,
  aside,
  end,
  below,
  trailing,
  inline,
  roomy,
  lead,
  onPress,
  onLongPress,
  actions,
  accessibilityLabel,
}: DenseRowProps) {
  const theme = useTheme();
  const { colors } = theme;
  const layout = useLayout();
  const { pad, width, regular } = layout;
  const { fontScale } = useWindowDimensions();
  // The blocks grow with their text, so "18.11." and "B180" stay whole at large text sizes; every row's block the same width.
  const blockWidth = { width: grownWidth(lead ? LEAD_BLOCK : BLOCK, fontScale) };
  const leadTitle = regular ? styles.leadTitle : styles.leadTitleCompact;
  const stacked = Boolean(lead) && leadStacks(layout);
  const oneLine = Boolean(inline && width >= INLINE_MIN);
  const large = Boolean(roomy && regular) || Boolean(lead);
  // A block's words in its colour, kept readable on the block's own tint.
  const blockFill = (colour: string) => theme.tint(colour, "soft", colors.card);
  const blockInk = (colour: string) => theme.ink(colour, blockFill(colour));
  const dateFill = date ? (date.fill ?? blockFill(date.color)) : colors.card;
  const dateInk = date ? theme.ink(date.color, dateFill) : colors.text;
  const dateFrame = date && !date.fill ? theme.softFrame(date.color) : null;
  // In a wide row the states follow the title, as a row's pills did, and the facts keep the right; else they lead the meta line.
  const statesWithTitle = oneLine && Boolean(states?.length);
  // Under the title the meta line has the text's column, and keeps no part whole that is wider (`keepParts`' room).
  const line = useLineRoom(
    oneLine
      ? []
      : [
          ...(states ?? []).map((state) => ({ text: state.label, face: "semibold" as const })),
          ...(meta ? [{ text: meta }] : []),
        ],
    (lead ? LEAD_META : TYPE.meta) * textScale("meta", fontScale),
  );
  // A file name's joints break where it is wider than the title's column (`breakJoints`).
  const titleFace = seen || lightTitle ? "regular" : "semibold";
  const titleSize =
    (lead ? (regular ? TYPE.section : TYPE_COMPACT.section) : large ? TYPE.body : TYPE.dense) *
    textScale("rowTitle", fontScale);
  const titleRoom = useLineRoom([{ text: title, face: titleFace }], titleSize, breakJoints);
  const shownTitle = breakJoints(title, titleRoom.room(titleFace));
  // Each state keeps its "·" behind it, in its own colour, when anything follows it on the line (`following`: the meta).
  const words = (following: Part) => {
    const runs = partRuns(
      [...(states ?? []).map((state) => keepParts(state.label, undefined, line.room("semibold"))), following],
      true,
    );
    return (states ?? []).map((state, i) => (
      <Txt
        key={state.label}
        variant="meta"
        tone={state.tone === "ink" ? "text" : TONE_TEXT[state.tone ?? "neutral"]}
        style={styles.state}
      >
        {runs[i]}
      </Txt>
    ));
  };
  const metaLine =
    (!statesWithTitle && states?.length) || meta ? (
      <Txt
        variant="meta"
        tone={lead ? "text" : metaTone}
        numberOfLines={metaLines}
        style={[oneLine ? styles.inlineMeta : null, lead ? styles.leadMeta : null]}
      >
        {statesWithTitle ? null : words(meta)}
        {meta ? keepParts(meta, undefined, line.room()) : null}
      </Txt>
    ) : null;
  const titleLook = {
    variant: large ? "rowTitle" : "denseTitle",
    tone: dimmed ? "muted" : selected ? "accentText" : "text",
  } as const;
  const titleText = (
    <Txt
      {...titleLook}
      numberOfLines={titleLines}
      strike={strike && !statesWithTitle}
      style={[lead ? leadTitle : null, seen || lightTitle ? styles.seen : null, aside ? styles.grow : null]}
    >
      {statesWithTitle ? (
        <>
          {/* Only the title is struck: a struck "fällt aus" would say the opposite. */}
          {strike ? (
            <Txt {...titleLook} strike>
              {shownTitle}
            </Txt>
          ) : (
            typeset(shownTitle)
          )}
          <Txt variant="meta">{"  "}</Txt>
          {words(null)}
        </>
      ) : (
        shownTitle
      )}
    </Txt>
  );
  const dateBlock = date ? (
    <View
      style={[
        styles.block,
        lead ? styles.leadBlock : null,
        blockWidth,
        stacked ? styles.stackedBlock : null,
        { backgroundColor: dateFill },
      ]}
      accessible={false}
    >
      {dateFrame ? <View style={[styles.blockFrame, { borderColor: dateFrame }]} /> : null}
      <Txt variant={lead ? "meta" : "small"} style={[lead ? null : styles.blockText, { color: dateInk }]}>
        {weekdayShort(date.date)}
      </Txt>
      <Txt variant="label" tabular style={[styles.blockText, lead ? styles.leadDate : null, { color: dateInk }]}>
        {dayMonth(date.date)}
      </Txt>
    </View>
  ) : null;
  const content = (
    <View style={[styles.row, { paddingHorizontal: pad }, large ? styles.large : null, lead ? styles.lead : null]}>
      {selected ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      {stacked ? null : dateBlock}
      {block && "code" in block ? (
        <View
          style={[styles.block, styles.codeBlock, blockWidth, { backgroundColor: blockFill(block.color) }]}
          accessible={false}
        >
          <Txt variant="label" tabular fit style={[styles.blockText, { color: blockInk(block.color) }]}>
            {block.code}
          </Txt>
        </View>
      ) : null}
      {block && "symbol" in block ? (
        // A symbol on a round disc, as every row's symbol (`Row`, `SettingRow`); square blocks are for dates and module codes.
        <View style={[styles.symbolSlot, blockWidth]} accessible={false}>
          <View style={[styles.disc, { backgroundColor: blockFill(block.color) }]}>
            <Icon name={block.symbol} size={ICON.symbol} color={block.color} />
          </View>
        </View>
      ) : null}
      {leading}
      <View
        style={styles.body}
        onLayout={(event) => {
          line.onLayout(event);
          titleRoom.onLayout(event);
        }}
      >
        {stacked ? dateBlock : null}
        {aside ? (
          <View style={styles.titleLine}>
            {titleText}
            {typeof aside === "string" ? (
              <Txt variant="meta" tone="muted" tabular>
                {aside}
              </Txt>
            ) : (
              aside
            )}
          </View>
        ) : (
          titleText
        )}
        {oneLine ? null : metaLine}
        {below}
      </View>
      {oneLine ? metaLine : null}
      {trailing}
      {value ? (
        <Txt variant="body" tabular numberOfLines={1}>
          {value}
        </Txt>
      ) : null}
      {end ? <EndView end={end} /> : null}
    </View>
  );
  if (!onPress && !onLongPress) return content;
  const spoken = rowActions(end?.kind === "check" || end?.kind === "select" ? endAction(end, true) : null, actions);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={spoken?.accessibilityActions}
      onAccessibilityAction={spoken?.onAccessibilityAction}
      accessibilityState={endState(end, selected)}
      style={({ pressed }) =>
        pressed ? { backgroundColor: colors.surface2 } : selected ? { backgroundColor: colors.accentSoft } : null
      }
    >
      {content}
    </Pressable>
  );
});
