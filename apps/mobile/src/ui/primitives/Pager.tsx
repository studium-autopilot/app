import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactElement } from "react";
import { Animated, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useReduceMotion } from "../tokens/useReduceMotion";
import { pagerTurns } from "./pagerTurns";

const GROWS_MS = 180;

export interface PagerProps {
  count: number;
  index: number;
  /** Grows whenever the parent asks for `index` itself, the same one too: a swipe on its way no longer counts. */
  asked?: number;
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
function Pages({
  count,
  index,
  asked = 0,
  onIndex,
  width,
  heightOf,
  renderPage,
  reduce,
}: PagerProps & { reduce: boolean }) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [start] = useState(() => ({ x: index * width, y: 0 }));
  /** The page under the finger, whose neighbours a quick second swipe reaches before the first has come to rest. */
  const [near, setNear] = useState(index);
  const [turns] = useState(() => pagerTurns(index));
  const heard = useRef(asked);
  // The pages come to rest after the event that said so, when the parent may have drawn anew.
  const latest = useRef(onIndex);
  latest.current = onIndex;

  // The web's scroll view knows no `contentOffset`.
  useLayoutEffect(() => {
    list.current?.scrollTo({ ...start, animated: false });
  }, [start]);
  useEffect(() => {
    if (turns.shows(index) && heard.current === asked) return;
    heard.current = asked;
    const beside = turns.ask(index) <= 1;
    list.current?.scrollTo({ x: index * width, y: 0, animated: beside && !reduce });
  }, [turns, index, asked, width, reduce]);
  useEffect(() => {
    turns.arrive();
    return turns.leave;
  }, [turns]);

  const pageAt = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    Math.min(count - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
  const stands = (page: number) =>
    turns.stands(
      page,
      (to) => latest.current(to),
      (to) => list.current?.scrollTo({ x: to * width, y: 0, animated: false }),
    );

  return (
    <ScrollView
      ref={list}
      horizontal
      pagingEnabled
      contentOffset={start}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => turns.drag(true)}
      onScrollEndDrag={(e) => {
        turns.drag(false);
        stands(pageAt(e));
      }}
      onScroll={(e) => {
        const page = pageAt(e);
        if (stands(page) && page !== near) setNear(page);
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
