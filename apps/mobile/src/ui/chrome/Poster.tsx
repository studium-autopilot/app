import { useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "../primitives/Text";
import { headTop, NAV_FOOTPRINT, navBar, pageEnd } from "../tokens/layout";
import { artSize, POSTER_FIELD } from "../tokens/poster";
import { POSTER, SPACE, TYPE_COMPACT } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { PosterScope } from "../tokens/useTheme";
import { PageHead } from "./PageHead";
import { usePageTop } from "./pageTop";

/** Under this height (a phone on its side) the sentence at full size would push the button off the page. */
const SHORT = 500;
/** The words' measure beside the picture. */
const WORDS = 560;

/**
 * A page that is a poster to its edges: a picture as large as the room allows, one sentence, the buttons at its foot. The picture
 * gives way first (large text, a phone on its side), and only then does the page scroll. Where the page is wider than high the
 * picture stands beside the words. `title`: the page's head, as on every page; without one the poster covers it (`PlanSetupDone`).
 * `quiet`: the way past it, on ≡'s own line at the foot of a phone, so the field has no empty strip under its button.
 */
export function Poster({
  title,
  art,
  headline,
  text,
  children,
  quiet,
}: {
  title?: string;
  /** Drawn into a square of `size`; decoration, so VoiceOver passes it. */
  art: (size: number) => ReactNode;
  headline: string;
  text?: string | undefined;
  children?: ReactNode;
  quiet?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { regular, margin, width, edge } = useLayout();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const scroll = useRef<ScrollViewInstance>(null);
  usePageTop(scroll, 0);
  const short = window.height < SHORT * Math.max(1, window.fontScale);
  const beside = width >= 600 && width > window.height * 0.9;
  const foot = Boolean(quiet) && !beside;
  const size = artSize(room);
  const side = Math.max(margin, regular ? SPACE.xxl : SPACE.xl);
  const picture = (
    <View
      style={[styles.art, beside ? null : { marginHorizontal: SPACE.m - side }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setRoom((held) => (held.width === w && held.height === h ? held : { width: w, height: h }));
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {size ? art(size) : null}
    </View>
  );
  const words = (
    <View style={[beside ? styles.beside : styles.words, short ? styles.close : null]}>
      <View style={styles.text} accessibilityLiveRegion="polite">
        <View accessibilityRole="header">
          <Txt variant="poster" hyphens={false} style={short && beside ? styles.shortWords : null}>
            {headline}
          </Txt>
        </View>
        {text ? <Txt variant="body">{text}</Txt> : null}
      </View>
      {children || (quiet && !foot) ? (
        <View style={styles.actions}>
          {children}
          {foot ? null : quiet}
        </View>
      ) : null}
    </View>
  );
  return (
    <PosterScope value>
      <View style={[styles.field, styles.fill]}>
        <ScrollView
          ref={scroll}
          contentInsetAdjustmentBehavior="never"
          alwaysBounceVertical={false}
          contentContainerStyle={[
            styles.page,
            {
              paddingTop: headTop(insets.top, regular),
              paddingHorizontal: side,
              paddingBottom: foot ? navBar(insets.bottom, edge).bottom : pageEnd(insets.bottom, edge) + insets.bottom,
            },
          ]}
        >
          {title ? <PageHead title={title} /> : null}
          <View style={[styles.body, beside ? styles.row : null]}>
            {beside ? words : picture}
            {beside ? picture : words}
          </View>
          {foot ? <View style={styles.foot}>{quiet}</View> : null}
        </ScrollView>
      </View>
    </PosterScope>
  );
}

const styles = StyleSheet.create({
  field: { backgroundColor: POSTER.field[1], backgroundImage: POSTER_FIELD },
  fill: { flex: 1 },
  page: { flexGrow: 1 },
  body: { flexGrow: 1 },
  row: { flexDirection: "row", gap: SPACE.xxl },
  art: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", marginVertical: SPACE.m },
  words: { gap: SPACE.xl },
  beside: { flex: 1, maxWidth: WORDS, justifyContent: "center", gap: SPACE.xxl },
  close: { gap: SPACE.l },
  shortWords: { fontSize: TYPE_COMPACT.poster * 0.8, lineHeight: TYPE_COMPACT.poster * 0.86, letterSpacing: -1 },
  text: { gap: SPACE.m },
  actions: { gap: SPACE.xs },
  // As high as ≡ beside it, and clear of it on both sides, so the words stay in the middle.
  foot: { minHeight: NAV_FOOTPRINT, marginTop: SPACE.m, paddingHorizontal: NAV_FOOTPRINT, justifyContent: "center" },
});
