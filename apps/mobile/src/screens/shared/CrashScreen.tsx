import { router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { Component, useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { crashState, CRASH_TEXT, NO_CRASH, type CrashState } from "./crashState";

/**
 * Instead of a blank app when a screen throws while it draws: what happened in one sentence, that the student's data is safe,
 * and two ways on, trying the same screen again or starting over on Heute. Works outside every provider (the root's
 * `ErrorBoundary` draws it where the store and the colour set are gone), so it takes the default colour set there.
 */
export function CrashScreen({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  // A throw before the first screen would otherwise keep the splash until its limit.
  useEffect(() => void SplashScreen.hideAsync().catch(() => {}), []);
  const home = () => {
    onRetry();
    try {
      router.replace("/");
    } catch {
      // No navigator yet (the root itself threw): the retry draws Heute anyway.
    }
  };
  return (
    <View style={[StyleSheet.absoluteFill, styles.page, { backgroundColor: colors.bg }]} accessibilityViewIsModal>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.frame }]}>
        <View accessible accessibilityRole="header">
          <Txt variant="title500">{CRASH_TEXT.title}</Txt>
        </View>
        <Txt tone="muted">{CRASH_TEXT.body}</Txt>
        <View style={styles.actions}>
          <Button label={CRASH_TEXT.retry} variant="main" wide onPress={onRetry} />
          <Button label={CRASH_TEXT.home} variant="quiet" wide onPress={home} />
        </View>
      </View>
    </View>
  );
}

/** Catches what the tree under it throws while drawing and shows `CrashScreen` there, inside the app's providers and colours. */
export class RenderGuard extends Component<{ children: ReactNode }, CrashState> {
  override state: CrashState = NO_CRASH;

  static getDerivedStateFromError(error: unknown): CrashState {
    return crashState(error);
  }

  retry = () => this.setState(NO_CRASH);

  override render() {
    return this.state.failed ? <CrashScreen onRetry={this.retry} /> : this.props.children;
  }
}

const styles = StyleSheet.create({
  page: { alignItems: "center", justifyContent: "center", padding: SPACE.xl },
  card: { gap: SPACE.m, padding: SPACE.l, borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, width: "100%", maxWidth: 420 },
  actions: { gap: SPACE.s, marginTop: SPACE.s },
});
