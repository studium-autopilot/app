import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactElement } from "react";
import { Animated, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useReduceMotion } from "../tokens/useReduceMotion";

/** Without a new scroll event for this long the pages have come to rest: web and Windows send no event for it. */
const RESTS_MS = 120;
const GROWS_MS = 180;

export interface PagerProps {
  count: number;
  index: number;
  onIndex: (index: number) => void;
  /** A page's, as the parent measured it. */
  width: number;
  heightOf: (index: number) => number;
  renderPage: (index: number) => ReactElement;
}

/**
 * Pages side by side, one in sight, turned by a swipe or by `index` (the ‹ › beside a title, "Heute"): weeks, months. Only the
 * neighbours are drawn, and only the page in sight is there for a screen reader. Pages of different heights (`heightOf`) let the
 * content under them follow.
 */
export function Pager(props: PagerProps) {
  const { index, heightOf } = props;
  const reduce = useReduceMotion();
  const height = heightOf(index);
  const [grown] = useState(() => new Animated.Value(height));
  useEffect(() => {
    Animated.timing(grown, { toValue: height, duration: reduce ? 0 : GROWS_MS, useNativeDriver: false }).start();
  }, [grown, height, reduce]);
  return (
    <Animated.View style={{ height: grown, overflow: "hidden" }}>
      {/* Another width lays the pages out anew, on the page in sight. */}
      <Pages key={props.width} {...props} reduce={reduce} />
    </Animated.View>
  );
}

/**
 * Every page has its place from the start, empty until it is near. A list that mounts only what is near (`FlatList`) fills the
 * rest with one wide spacer, and a browser snaps to that as to a page: after a jump from February to today the weeks ran back to
 * the first one by themselves.
 */
function Pages({ count, index, onIndex, width, heightOf, renderPage, reduce }: PagerProps & { reduce: boolean }) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [start] = useState(() => ({ x: index * width, y: 0 }));
  /** The page under the finger, whose neighbours a quick second swipe reaches before the first has come to rest. */
  const [near, setNear] = useState(index);
  const shown = useRef(index);
  const dragging = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The web reports a last scroll 100 ms after the pages were taken away, at 0: laid out anew, the month went to its first page. */
  const gone = useRef(false);

  // The web's scroll view knows no `contentOffset`.
  useLayoutEffect(() => {
    list.current?.scrollTo({ ...start, animated: false });
  }, [start]);
  useEffect(() => {
    if (shown.current === index) return;
    const beside = Math.abs(shown.current - index) === 1;
    shown.current = index;
    list.current?.scrollTo({ x: index * width, y: 0, animated: beside && !reduce });
  }, [index, width, reduce]);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (rest.current) clearTimeout(rest.current);
    };
  }, []);

  const pageAt = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    Math.min(count - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
  const settle = (page: number) => {
    if (gone.current) return;
    if (rest.current) clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      if (dragging.current || page === shown.current) return;
      shown.current = page;
      onIndex(page);
    }, RESTS_MS);
  };

  return (
    <ScrollView
      ref={list}
      horizontal
      pagingEnabled
      contentOffset={start}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => {
        dragging.current = true;
      }}
      onScrollEndDrag={(e) => {
        dragging.current = false;
        settle(pageAt(e));
      }}
      onScroll={(e) => {
        if (gone.current) return;
        const page = pageAt(e);
        if (page !== near) setNear(page);
        settle(page);
      }}
    >
      {Array.from({ length: count }, (_, page) => (
        <View
          key={page}
          style={{ width, height: heightOf(page) }}
          aria-hidden={page !== index}
          accessibilityElementsHidden={page !== index}
          importantForAccessibility={page === index ? "auto" : "no-hide-descendants"}
        >
          {Math.min(Math.abs(page - index), Math.abs(page - near)) <= 1 ? renderPage(page) : null}
        </View>
      ))}
    </ScrollView>
  );
}
