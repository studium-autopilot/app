import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withAlpha } from "../tokens/colour";
import { headTop, pageEnd } from "../tokens/layout";
import { KeyboardPadding } from "./KeyboardPadding";
import { useKeyboardRoom } from "./useKeyboardRoom";
import { PageHead, type PageHeadProps } from "./PageHead";
import { pullControl, type PullOutcome } from "./pullPhase";
import { PullFailedMark, usePull } from "./usePull";
import { pageStart, usePageTop } from "./pageTop";
import { useSheetFloat } from "./sheetFloat";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { PAGE_SCROLL } from "./WebChrome";

export interface ScreenProps {
  children: ReactNode;
  /**
   * Pull to refresh ("Aktualisieren"): resolves when the refresh the pull started or joined ended. The spinner shows for a pull
   * only; without `noted` it runs until then, and "failed" turns it into a red cross for a moment (`pullPhase.ts`).
   */
  onRefresh?: () => Promise<PullOutcome>;
  /** The refresh a pull runs shows in the sync note (`useRefresh`): the spinner only answers the pull. */
  noted?: boolean;
  /** The sync note is up for the refresh the student asked for: a `noted` page's spinner folds (`pullPhase.ts`). */
  noteUp?: boolean;
  /** Read as the pull's refresh ended: the sync note told its ending (`noteTells`); else the pull shows it, the cross for a failure. */
  noteTold?: () => boolean;
  /** Space between sections; the layout's `gap` by default (16 on an iPhone, 24 on an iPad). */
  gap?: number;
  /**
   * The page holds a text field: the scroll view lifts a focused field above the keyboard (React Native's
   * `automaticallyAdjustKeyboardInsets`) and a drag pulls the keyboard down. It moves the page only by what that field needs;
   * the head stays where it is, and so does a page under a sheet or under the page on top (`useUnderBar`).
   */
  keyboard?: boolean;
  /** A bar pinned to the top edge, full width (sheets). */
  header?: ReactNode;
  /** The student starts scrolling (Heute freezes its measured height then). */
  onScrollBeginDrag?: () => void;
  /** The content grew or shrank (Prüfungen keeps the exam a link named in its place while the page settles). */
  onContentSizeChange?: () => void;
  /** While the page scrolls: how far its end lies below the screen's bottom edge, and how far it is scrolled. */
  onScroll?: (below: number, offset: number) => void;
  /** A page's head (title, back, actions) at the top of the page; the pages have no native bar. */
  head?: PageHeadProps;
  /**
   * The head stays where it is and only what follows scrolls, fading out under it: a short head that should stay in sight
   * while the student types (a search page with its field in the head, the event page with its note). A layout choice, not
   * what keeps a page still while the keyboard comes: that is `keyboard`.
   */
  pinned?: boolean;
  /** The page draws a head of its own as its first block (Heute's greeting): it begins where a `head` would. */
  ownHead?: boolean;
  /**
   * How much of the room for ≡ under the page's last block (`pageEnd`) the page doesn't need, because its last blocks keep ≡'s
   * room themselves: Heute in iPad landscape, whose lists' card ends above ≡ beside a week that ends at the bottom margin. With
   * the room again under it, the page that fits the screen scrolled by it (70 pt on the web's 1366×1024, review 17.11.).
   */
  endInside?: number;
  /** The page's scroll view, for a page that scrolls to one of its rows itself (Prüfungen opening the exam a link named). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
}

/**
 * What a refresh brings above the block being read (a "Neu" section, a notice) pushes nothing away: iOS and Android keep the first
 * visible block of the page where it is, as the Windows app's Chromium does by itself. A block is what the page puts directly into
 * `Screen`: a view around several makes them one, and rows added inside a group still push its other rows down unless the group is
 * `held` (`RowGroup`). A sheet's pinned header would always be that block.
 */
const HOLD = { minIndexForVisible: 0 };

/**
 * The scrolling page with its head (`PageHead`) at the top: page colour, the layout's margins and gaps. The head begins at
 * `headTop`, on a phone just under the Dynamic Island, and the content follows it 8 pt below (16 on an iPad).
 */
export function Screen({
  children,
  onRefresh,
  noted,
  noteUp,
  noteTold,
  gap,
  keyboard,
  header,
  onScrollBeginDrag,
  onContentSizeChange,
  onScroll,
  head,
  ownHead,
  pinned,
  endInside = 0,
  scrollRef,
}: ScreenProps) {
  const { colors } = useTheme();
  const { margin, regular, gap: sectionGap, edge } = useLayout();
  const insets = useSafeAreaInsets();
  const sheetFloat = useSheetFloat();
  const pull = usePull(onRefresh, noted, noteUp, noteTold);
  const control = pullControl(pull.phase);
  const between = gap ?? sectionGap;
  // Between the head and the content: 8 pt on a phone, 16 on an iPad.
  const underHead = regular ? SPACE.l : SPACE.s;
  const fixedHead = head && pinned ? head : null;
  // The scroll view insets its content by the safe area; a page's head moves from there to `headTop`. Under a pinned head the
  // scroll view begins below the safe area.
  // Android's scroll view doesn't inset its content as UIKit's does: there the page adds the status bar's height itself.
  const systemTop = Platform.OS === "android" && !fixedHead ? insets.top : 0;
  const begins =
    systemTop +
    (fixedHead ? underHead : head || ownHead ? headTop(insets.top, regular) - insets.top : header ? 0 : SPACE.s);
  // A keyboard page under the status bar holds the bar's height as its own inset (`useUnderBar`); a pinned head's scroll view
  // and a sheet's don't reach under it.
  const underBar = Boolean(keyboard) && !fixedHead && !header;
  const { inset, top } = pageStart(insets.top, begins, underBar && Boolean(ownHead));
  const bar = useUnderBar(underBar, inset);
  // A keyboard page takes back the room a keyboard left once no field of the app has focus (`staleKeyboardRoom`).
  const room = useKeyboardRoom(Boolean(keyboard));
  // Without UIKit's adjustment, which only iOS has, the content keeps clear of the home indicator or Android's bar itself.
  const end = underBar || Platform.OS !== "ios" ? insets.bottom : 0;
  // A sheet has no ≡ and needs only a clean margin, but in the Windows app, where the sync note floats over it (`SheetSyncNote`).
  const bottom = header && !sheetFloat ? SPACE.l : pageEnd(insets.bottom, edge, endInside);
  const sheet = useSheetScroll(Boolean(header) && Platform.OS === "android");
  const barScroll = bar.scroll;
  const rising = usePageTop(barScroll, Platform.OS === "ios" && !fixedHead ? -inset : 0);
  const scrollNode = useCallback(
    (node: ScrollViewInstance | null) => {
      barScroll.current = node;
      if (scrollRef) scrollRef.current = node;
    },
    [barScroll, scrollRef],
  );
  const page = (
    <ScrollView
      ref={scrollNode}
      style={[{ backgroundColor: colors.bg }, PAGE_SCROLL]}
      scrollToOverflowEnabled={rising}
      {...bar.props}
      contentInset={{ top: underBar ? inset : 0, bottom: room.bottom }}
      onScrollBeginDrag={(e) => {
        room.check(e);
        onScrollBeginDrag?.();
      }}
      onScroll={
        onScroll || keyboard
          ? (e) => {
              room.check(e);
              bar.track(e);
              if (!onScroll) return;
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              // Measured to the page's end (the home indicator's room, `end`, is padding) and the screen's edge: the room the
              // keyboard adds under the page while it is up is neither (Heute's held lists would let go while a to-do is typed).
              onScroll(contentSize.height - end - contentOffset.y - layoutMeasurement.height, contentOffset.y);
            }
          : undefined
      }
      onContentSizeChange={onContentSizeChange}
      maintainVisibleContentPosition={header ? undefined : HOLD}
      scrollEventThrottle={onScroll || keyboard ? 100 : undefined}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={keyboard ? "interactive" : "on-drag"}
      automaticallyAdjustKeyboardInsets={keyboard}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={control.refreshing}
            onRefresh={pull.start}
            tintColor={control.spinnerClear ? "transparent" : colors.muted}
          />
        ) : undefined
      }
      stickyHeaderIndices={header ? [0] : undefined}
      {...sheet.props}
      contentContainerStyle={[
        {
          paddingHorizontal: margin,
          paddingTop: Math.max(0, top),
          marginTop: Math.min(0, top),
          paddingBottom: bottom + end,
          gap: between,
        },
        sheet.fill,
      ]}
    >
      {header ? <View style={{ marginHorizontal: -margin, backgroundColor: colors.bg }}>{header}</View> : null}
      {head && !fixedHead ? (
        <View style={{ marginBottom: underHead - between }}>
          <PageHead {...head} />
        </View>
      ) : null}
      {children}
      {/* Last, so a sticky header keeps index 0; laid out on its own, above the content. */}
      {control.cross ? <PullFailedMark contentTop={top} /> : null}
    </ScrollView>
  );
  if (!fixedHead) return <KeyboardPadding active={Boolean(keyboard)}>{page}</KeyboardPadding>;
  return (
    <KeyboardPadding active={Boolean(keyboard)}>
      <View style={[styles.fill, { backgroundColor: colors.bg }]}>
        <View style={{ paddingTop: headTop(insets.top, regular), paddingHorizontal: margin }}>
          <PageHead {...fixedHead} />
        </View>
        <View style={styles.fill}>
          {page}
          {/* What scrolls fades out under the head, as under the status bar's band. */}
          <View
            pointerEvents="none"
            style={[
              styles.fade,
              {
                height: underHead,
                backgroundImage: `linear-gradient(to bottom, ${colors.bg}, ${withAlpha(colors.bg, 0)})`,
              },
            ]}
          />
        </View>
      </View>
    </KeyboardPadding>
  );
}

/**
 * A keyboard page resting under the status bar holds the safe area as its scroll view's own content inset, not as UIKit's
 * automatic adjustment (`active`). Whenever a keyboard comes or goes, React Native sets every keyboard-aware scroll view's offset
 * no lower than `-contentInset.top`; with the adjustment that is 0, so a page resting at -59 (an iPad: -24) jumped up by the
 * status bar's height for its own field, a sheet's over it and the page's on top of it (review o4: the module page behind its
 * status sheet, its title cut in half). With the inset its own, that floor is where the page rests, and the keyboard moves a
 * page only to lift its focused field. The start offset is given once: as a prop that changes, a new safe area (an iPhone
 * turned) would send the page to its top. A page resting at its top stays there when the safe area changes.
 */
function useUnderBar(active: boolean, insetTop: number) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [start] = useState({ x: 0, y: -insetTop });
  const resting = useRef(true);
  const barTop = useRef(insetTop);
  useEffect(() => {
    if (barTop.current === insetTop) return;
    barTop.current = insetTop;
    // A frame later, once the new inset is on the scroll view: the old one would hold the page at its floor.
    if (active && resting.current)
      requestAnimationFrame(() => scroll.current?.scrollTo({ y: -insetTop, animated: false }));
  }, [active, insetTop]);
  // Every scroll ends in one of these events, which carry where it stopped; the throttled `onScroll` may miss the last frame.
  const track = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentInset } = e.nativeEvent;
    resting.current = contentOffset.y <= 1 - (contentInset?.top ?? 0);
  };
  const props = active
    ? {
        contentInsetAdjustmentBehavior: "never" as const,
        contentOffset: start,
        onScrollEndDrag: track,
        onMomentumScrollEnd: track,
        onScrollToTop: track,
      }
    : { contentInsetAdjustmentBehavior: "automatic" as const };
  return { scroll, track, props };
}

/**
 * A sheet route on Android is Material's bottom sheet, which hands a drag down to its scroll view only while that view takes part
 * in nested scrolling: without it the sheet took every drag down and closed instead of scrolling back up. Android's scroll view
 * takes no drag that begins on a row while its content fits, and then the sheet didn't move either; content a pixel taller than
 * the sheet lets every drag through, so a short sheet still closes from anywhere. Material reads which view scrolls only when
 * the sheet is laid out, so it takes part from the start, not only once the content outgrows the sheet. Nothing elsewhere.
 */
function useSheetScroll(active: boolean) {
  const [height, setHeight] = useState(0);
  if (!active) return { props: {}, fill: undefined };
  return {
    props: { nestedScrollEnabled: true, onLayout: (e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height) },
    fill: height > 0 ? { minHeight: height + 1 } : undefined,
  };
}

/**
 * A vertical run of blocks: by default cards and groups of one topic (the layout's `stack`, 8 pt on an iPhone); `sections`
 * spaces them as a page's sections (the layout's `gap`).
 */
export function Section({ children, gap, sections }: { children: ReactNode; gap?: number; sections?: boolean }) {
  const layout = useLayout();
  return <View style={{ gap: gap ?? (sections ? layout.gap : layout.stack) }}>{children}</View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  fade: { position: "absolute", top: 0, left: 0, right: 0 },
});
