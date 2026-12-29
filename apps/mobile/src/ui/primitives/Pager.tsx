import { useEffect, useRef, useState, type ComponentRef, type ReactElement } from "react";
import { Animated, FlatList, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useReduceMotion } from "../tokens/useReduceMotion";

/** Without a new scroll event for this long the pages have come to rest: web and Windows send no event for it. */
const RESTS_MS = 120;
const GROWS_MS = 180;

/**
 * Pages side by side, one in sight, turned by a swipe or by `index` (the ‹ › beside a title, "Heute"): weeks, months. Only the
 * neighbours are drawn, and only the page in sight is there for a screen reader. Pages of different heights (`heightOf`) let the
 * content under them follow.
 */
export function Pager({
  count,
  index,
  onIndex,
  width,
  heightOf,
  renderPage,
}: {
  count: number;
  index: number;
  onIndex: (index: number) => void;
  /** A page's, as the parent measured it. */
  width: number;
  heightOf: (index: number) => number;
  renderPage: (index: number) => ReactElement;
}) {
  const list = useRef<ComponentRef<typeof FlatList<number>>>(null);
  const reduce = useReduceMotion();
  const shown = useRef(index);
  const dragging = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const height = heightOf(index);
  const [grown] = useState(() => new Animated.Value(height));
  const [pages] = useState(() => Array.from({ length: count }, (_, i) => i));

  useEffect(() => {
    Animated.timing(grown, { toValue: height, duration: reduce ? 0 : GROWS_MS, useNativeDriver: false }).start();
  }, [grown, height, reduce]);
  useEffect(() => {
    if (shown.current === index) return;
    const near = Math.abs(shown.current - index) === 1;
    shown.current = index;
    list.current?.scrollToIndex({ index, animated: near && !reduce });
  }, [index, reduce]);
  useEffect(
    () => () => {
      if (rest.current) clearTimeout(rest.current);
    },
    [],
  );

  const settle = (x: number) => {
    if (rest.current) clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      const page = Math.min(count - 1, Math.max(0, Math.round(x / width)));
      if (dragging.current || page === shown.current) return;
      shown.current = page;
      onIndex(page);
    }, RESTS_MS);
  };
  const offset = (e: NativeSyntheticEvent<NativeScrollEvent>) => e.nativeEvent.contentOffset.x;

  return (
    <Animated.View style={{ height: grown, overflow: "hidden" }}>
      <FlatList
        // Another width lays the pages out anew, on the page in sight.
        key={width}
        ref={list}
        horizontal
        pagingEnabled
        data={pages}
        keyExtractor={String}
        initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          dragging.current = true;
        }}
        onScrollEndDrag={(e) => {
          dragging.current = false;
          settle(offset(e));
        }}
        onScroll={(e) => settle(offset(e))}
        renderItem={({ item }) => (
          <View
            style={{ width, height: heightOf(item) }}
            aria-hidden={item !== index}
            accessibilityElementsHidden={item !== index}
            importantForAccessibility={item === index ? "auto" : "no-hide-descendants"}
          >
            {renderPage(item)}
          </View>
        )}
      />
    </Animated.View>
  );
}
