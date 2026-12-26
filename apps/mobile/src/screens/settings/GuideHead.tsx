import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, ICON, SPACE, TAP, Txt, useLayout, useTheme } from "../../ui";
import { StepBar } from "../onboarding/StageChrome";
import { startDesign } from "../onboarding/startDesign";
import { TrialGuideHead } from "../onboarding/trial/TrialGuideHead";

/** The guide is read as a column: this wide at most, on the stage and under it, so both keep one left edge. */
export const GUIDE_WIDTH = 760;
/** The sheet's page begins this far under its bar (`SheetScreen gap`), which the stage closes. */
export const GUIDE_GAP = SPACE.m;

/**
 * The head of a page of the setup guide, on the first start's stage: the way back, how far along the guide is with "3 von 8"
 * beside it in words, the page's title in the serif, and what the step is about: the screen with the place to tap or the
 * terminal (`picture`), under the title on an iPhone and at the largest text sizes, beside it on an iPad, where it takes the
 * stage's whole height, or "Weiter" would lie under the sheet's edge. A page without a picture has a stage as high as its title,
 * so no part of it stands empty. VoiceOver hears the bar's "Schritt 3 von 8" once; the words beside it are for the eye. Without
 * `place` (the choice, the end) there is nothing to go back to and no number to promise.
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
  if (startDesign() !== "today")
    return (
      <TrialGuideHead
        slate={startDesign() === "umschlag"}
        place={place}
        title={title}
        onBack={onBack}
        picture={picture}
      />
    );
  return <StageHead place={place} title={title} onBack={onBack} picture={picture} />;
}

function StageHead({ place, title, onBack, picture }: Parameters<typeof GuideHead>[0]) {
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
  const line = place ? (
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
  ) : null;
  return (
    <View
      style={[
        styles.stage,
        {
          backgroundColor: colors.stage,
          marginTop: -GUIDE_GAP,
          marginHorizontal: -margin,
          // A title that leads the stage stands as far from its top as from its bottom.
          paddingTop: place === null && typeof title === "string" ? SPACE.l : SPACE.xs,
          paddingHorizontal: Math.max(margin, side) + (regular ? 0 : pad),
        },
      ]}
    >
      <View style={styles.column}>
        {beside ? (
          <View style={styles.beside}>
            <View style={styles.left}>
              {line}
              <View style={styles.title}>{heading}</View>
            </View>
            <View style={styles.picture}>{picture}</View>
          </View>
        ) : (
          <>
            {line}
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
  stage: { paddingBottom: SPACE.l },
  column: { width: "100%", maxWidth: GUIDE_WIDTH, alignSelf: "center", gap: SPACE.m },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP },
  bar: { flex: 1 },
  beside: { flexDirection: "row", gap: SPACE.xl },
  left: { flex: 5 },
  title: { flex: 1, justifyContent: "center" },
  picture: { flex: 7, paddingTop: SPACE.s },
  done: { flexDirection: "row", alignItems: "center", gap: SPACE.l, paddingVertical: SPACE.l },
  fill: { flex: 1 },
  seal: { width: SEAL, height: SEAL, borderRadius: SEAL / 2, alignItems: "center", justifyContent: "center" },
});
