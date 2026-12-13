import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { SPACE, TAP } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { OnboardingProgress } from "../onboarding/OnboardingProgress";

/**
 * The head of a page of the setup guide: the way back, how far along the guide is as the first start shows it (a bar of one
 * segment per page, those done and the current one filled) with "3 von 8" beside it in words, then the page's title in the serif,
 * the one serif of the page. VoiceOver hears the bar's "Schritt 3 von 8" once; the words beside it are for the eye.
 */
export function GuideHead({ index, count, title, onBack }: { index: number; count: number; title: string | null; onBack: (() => void) | null }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <View style={[styles.head, { paddingHorizontal: pad }]}>
      <View style={styles.line}>
        <View style={styles.back}>
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8} style={styles.backHit}>
              <Icon name="chevron.backward" size={ICON.bar} color={colors.accentText} weight="semibold" />
            </Pressable>
          ) : null}
        </View>
        <OnboardingProgress index={index} count={count} />
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Txt variant="meta" tone="muted" tabular hyphens={false}>
            {`${index} von ${count}`}
          </Txt>
        </View>
      </View>
      {title ? (
        <View accessibilityRole="header">
          <Txt variant="title">{title}</Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: 32 },
  back: { width: TAP, height: 32, justifyContent: "center", marginLeft: -SPACE.m, marginRight: -SPACE.s },
  backHit: { width: TAP, height: TAP, justifyContent: "center", paddingLeft: SPACE.m },
});
