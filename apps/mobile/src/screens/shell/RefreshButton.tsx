import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { NAV_FOOTPRINT } from "../../ui/layout";
import { RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { PRESSED_OPACITY, SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { floatShadow, floatSurface } from "./floatLook";
import { isRefreshKey } from "./refreshKeys";

/** The full refresh a mouse or a key starts: the same as Heute's pull, which a mouse can't do. */
const SCOPE = "all";

/**
 * The Windows app's way to refresh, where a mouse can't pull (docs/design.md › Components): "Aktualisieren" left of ≡, in the
 * sync note's place and of its shape, so the note that follows grows out of the button that started it. Its own spinner shows
 * till the refresh reached ILIAS or Alma, or while one the app started runs; a click then joins it, and the note shows the rest.
 * Tab reaches it, Enter and Space press it; F5 and Ctrl+R do the same anywhere (`useRefreshKeys`).
 */
export function RefreshButton({ right, bottom }: { right: number; bottom: number }) {
  const { connections } = useSnapshot();
  const actions = useActions();
  const theme = useTheme();
  const { colors } = theme;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const running = connections.refresh.running;
  return (
    <Pressable
      onPress={() => void actions.refresh(SCOPE)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityLabel="Aktualisieren"
      accessibilityHint="Holt Termine, Stundenplan und Unterlagen neu, auch mit F5"
      accessibilityState={{ busy: running }}
      style={({ pressed }) => [
        styles.button,
        { right, bottom, minHeight: NAV_FOOTPRINT, backgroundColor: hovered ? colors.accentSoft : floatSurface(theme), boxShadow: floatShadow(theme) },
        // The keyboard's place, as the system draws it round a focused control: a ring outside the capsule.
        focused ? { outlineColor: colors.accentText, outlineStyle: "solid", outlineWidth: 2, outlineOffset: 2 } : null,
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <View style={styles.mark}>{running ? <ActivityIndicator size="small" color={colors.muted} /> : <Icon name="arrow.clockwise" size={ICON.symbol} color={colors.text} weight="semibold" />}</View>
      <Txt variant="meta" style={styles.label}>
        Aktualisieren
      </Txt>
    </Pressable>
  );
}

/**
 * F5 and Ctrl+R (`isRefreshKey`) start the full refresh, while `active`: in the Windows app, where they would otherwise be a
 * browser's reload. Caught before a text field can keep them, and never passed on, so they reload nothing; a held key's repeats
 * are caught too but start nothing more.
 */
export function useRefreshKeys(active: boolean): void {
  const actions = useActions();
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const press = (event: KeyboardEvent) => {
      if (!isRefreshKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) void actions.refresh(SCOPE);
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [active, actions]);
}

const styles = StyleSheet.create({
  button: {
    position: "absolute", flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s,
    borderRadius: RADIUS.pill,
  },
  // As wide as the spinner, so the label stays put while it turns.
  mark: { width: 20, alignItems: "center" },
  label: { fontWeight: "600" },
});
