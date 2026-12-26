import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, ICON, SPACE, TAP, Txt, useLayout, useTheme } from "../../../ui";
import { OnboardingProgress } from "../OnboardingProgress";

/**
 * The guide's head as a page of the first start: the slim row, the title and the step's picture lie on the sheet's own surface and
 * scroll with it. `slate`: how far along is the slate page's bar, else the sheet's page number.
 */
export function TrialGuideHead({
  slate,
  place,
  title,
  onBack,
  picture,
}: {
  slate: boolean;
  place: { index: number; count: number } | null;
  title: ReactNode;
  onBack: (() => void) | null;
  picture?: ReactNode;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <View style={[styles.head, { paddingHorizontal: pad }]}>
      {place ? (
        <View style={styles.bar}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Zurück"
              hitSlop={6}
              style={styles.back}
            >
              <Icon name="chevron.backward" size={ICON.bar} color={colors.accentText} weight="semibold" />
            </Pressable>
          ) : null}
          {slate ? (
            <OnboardingProgress index={place.index} count={place.count} onStage />
          ) : (
            <View pointerEvents="none" style={styles.folio}>
              <Txt variant="meta" tone="muted" tabular>
                {`${place.index} von ${place.count}`}
              </Txt>
            </View>
          )}
        </View>
      ) : null}
      {typeof title === "string" ? (
        <View accessibilityRole="header">
          <Txt variant="display" hyphens={false}>
            {title}
          </Txt>
        </View>
      ) : (
        title
      )}
      {picture}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: SPACE.l, width: "100%", maxWidth: 760, alignSelf: "center", paddingBottom: SPACE.s },
  bar: { flexDirection: "row", alignItems: "center", minHeight: TAP, gap: SPACE.s },
  back: { width: TAP, height: TAP, justifyContent: "center" },
  folio: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
