import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, ICON, SPACE, TAP, Txt, useLayout, useTheme } from "../../ui";
import { StepBar } from "../onboarding/StageChrome";

/** The guide is read as a column: this wide at most, on the stage and under it, so both keep one left edge. */
export const GUIDE_WIDTH = 760;
/** The sheet's page begins this far under its bar (`SheetScreen gap`), which the stage closes. */
export const GUIDE_GAP = SPACE.m;

/**
 * The head of a page of the setup guide, on the first start's stage: the way back, how far along the guide is with "3 von 8"
 * beside it in words, the page's title in the serif, and what the step is about: the screen with the place to tap or the
 * terminal (`picture`), under the title on an iPhone and at the largest text sizes, beside it on an iPad. A page without a
 * picture has a stage as high as its title, so no part of it stands empty. VoiceOver hears the bar's "Schritt 3 von 8" once; the
 * words beside it are for the eye. Without `place` (the end) there is nothing to go back to.
 */
export function GuideHead({
  place,
  title,
  onBack,
  picture = null,
}: {
  place: { index: number; count: number } | null;
  title: ReactNode;
  onBack: (() => void) | null;
  picture?: ReactNode;
}) {
  const { colors } = useTheme();
  const { margin, side, pad, regular, largeText } = useLayout();
  const beside = regular && !largeText && Boolean(picture);
  const heading =
    typeof title === "string" ? (
      <View accessibilityRole="header">
        <Txt variant="title" style={{ color: colors.onStage }}>
          {title}
        </Txt>
      </View>
    ) : (
      title
    );
  return (
    <View
      style={[
        styles.stage,
        {
          backgroundColor: colors.stage,
          marginTop: -GUIDE_GAP,
          marginHorizontal: -margin,
          paddingHorizontal: Math.max(margin, side) + (regular ? 0 : pad),
        },
      ]}
    >
      <View style={styles.column}>
        {place ? (
          <View style={styles.line}>
            <View style={styles.bar}>
              <StepBar onBack={onBack} index={place.index} count={place.count} onStage />
            </View>
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Txt variant="meta" tabular hyphens={false} style={{ color: colors.onStageMuted }}>
                {`${place.index} von ${place.count}`}
              </Txt>
            </View>
          </View>
        ) : null}
        {beside ? (
          <View style={styles.beside}>
            <View style={styles.title}>{heading}</View>
            <View style={styles.picture}>{picture}</View>
          </View>
        ) : (
          <>
            {heading}
            {picture}
          </>
        )}
      </View>
    </View>
  );
}

/** The end of the guide, on the same stage: the connection is there. */
export function GuideSeal({ names }: { names: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.done} accessibilityLiveRegion="polite">
      <View style={[styles.seal, { backgroundColor: colors.onStage }]}>
        <Icon name="checkmark" size={ICON.check} color={colors.stage} weight="semibold" />
      </View>
      <View style={styles.fill}>
        <Txt variant="display" style={{ color: colors.onStage }}>
          Verbunden
        </Txt>
        <Txt variant="body" style={{ color: colors.onStageMuted }}>
          {names}
        </Txt>
      </View>
    </View>
  );
}

const SEAL = 56;

const styles = StyleSheet.create({
  stage: { paddingTop: SPACE.xs, paddingBottom: SPACE.l },
  column: { width: "100%", maxWidth: GUIDE_WIDTH, alignSelf: "center", gap: SPACE.m },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP },
  bar: { flex: 1 },
  beside: { flexDirection: "row", alignItems: "center", gap: SPACE.xl, paddingBottom: SPACE.s },
  title: { flex: 5 },
  picture: { flex: 7 },
  done: { flexDirection: "row", alignItems: "center", gap: SPACE.l, paddingVertical: SPACE.l },
  fill: { flex: 1 },
  seal: { width: SEAL, height: SEAL, borderRadius: SEAL / 2, alignItems: "center", justifyContent: "center" },
});
