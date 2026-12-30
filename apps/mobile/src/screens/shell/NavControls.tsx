import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Keyboard, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openPage } from "../../runtime/navigation";
import { menuPages, SETTINGS_PAGE } from "../../runtime/pages";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  Icon,
  ICON,
  NAV_FOOTPRINT,
  navBar,
  PRESSED_OPACITY,
  RADIUS,
  SCRIM,
  SPACE,
  SYSTEM_RADIUS,
  useDialogFocus,
  useEscape,
  useLayout,
  usePosterUp,
  useTheme,
} from "../../ui";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { floatShadow, floatSurface, POSTER_MENU } from "./floatLook";
import { bodyLine, codeColumn, menuRows, menuWidth } from "./menuHeight";
import { menuOpenIn, type MenuOpen } from "./menuOpen";
import { menuPlacement } from "./menuPlacement";
import { PageMenuList, type DrawnMenuMetrics } from "./PageMenuList";

/** Where ≡ sits, matching iOS (`NavControls.ios.tsx`): pages end above `clear`. */
export function useNavBar() {
  const insets = useSafeAreaInsets();
  const { edge } = useLayout();
  return { right: insets.right + edge, ...navBar(insets.bottom, edge) };
}

/**
 * Unified React Native `NavControls` for Android and Web/Windows (`NavControls.ios.tsx` uses native SwiftUI Liquid Glass).
 * Adapts by viewport width (`useLayout().regular`): opens a floating anchored panel right above ≡ on regular/wide windows
 * (Windows, iPad-width web, Android tablets) and a height-fitted bottom sheet on compact/phone widths.
 */
export function NavControls() {
  const theme = useTheme();
  const { colors } = theme;
  const { regular } = useLayout();
  const bar = useNavBar();
  const poster = usePosterUp();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const buttonRef = useRef<ComponentRef<typeof View>>(null);
  const [state, setState] = useState<MenuOpen>({ regular, open: false });
  const now = menuOpenIn(state, regular);
  if (now !== state) setState(now);
  const open = now.open;
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const close = () => setState({ regular, open: false });
  const toggle = () => {
    Keyboard.dismiss();
    setState((was) => ({ regular, open: !menuOpenIn(was, regular).open }));
  };
  const go = (href: string) => {
    close();
    openPage(href);
  };
  useEscape(close, open);

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(event) => setArea(event.nativeEvent.layout)}
    >
      {regular && open ? (
        <FloatingPanel
          window={area ?? screen}
          insets={insets}
          bar={bar}
          triggerRef={buttonRef}
          onOpen={go}
          onClose={close}
        />
      ) : null}
      <Pressable
        ref={buttonRef}
        style={({ pressed }) => [
          styles.button,
          {
            right: bar.right,
            bottom: bar.bottom,
            ...(poster
              ? { backgroundColor: POSTER_MENU.surface }
              : { backgroundColor: floatSurface(theme), boxShadow: floatShadow(theme) }),
          },
          pressed ? { opacity: PRESSED_OPACITY } : null,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Seiten und Einstellungen"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={toggle}
      >
        <Icon name="line.3.horizontal" size={ICON.bar} color={poster ? POSTER_MENU.mark : colors.text} />
      </Pressable>
      {!regular ? (
        <Modal
          visible={open}
          transparent
          animationType="slide"
          statusBarTranslucent
          navigationBarTranslucent
          accessibilityLabel="Seiten"
          onRequestClose={close}
        >
          <View style={styles.sheetWrap}>
            <Pressable
              style={[styles.beside, { backgroundColor: SCRIM }]}
              accessibilityLabel="Schließen"
              tabIndex={-1}
              onPress={close}
            />
            <View
              accessibilityViewIsModal
              style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + SPACE.s }]}
            >
              <PageMenuList container={SYSTEM_RADIUS.sheet} width={screen.width} onOpen={go} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function FloatingPanel({
  window,
  insets,
  bar,
  triggerRef,
  onOpen,
  onClose,
}: {
  window: { width: number; height: number };
  insets: { top: number; right: number; bottom: number; left: number };
  bar: { right: number; bottom: number };
  triggerRef: RefObject<ComponentRef<typeof View> | null>;
  onOpen: (href: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { study, timetable, settings } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, settings: s.settings }),
    shallowEqual,
  );
  const { today } = useNow();
  const screen = useWindowDimensions();
  const panelRef = useRef<ComponentRef<typeof View>>(null);
  const [drawn, setDrawn] = useState<DrawnMenuMetrics | null>(null);
  useDialogFocus(panelRef, { open: true, returnFocusRef: triggerRef });

  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const pages = menuPages(isOtherProgramme(study.profile));
  const names = modules.map((code) => moduleShort(study.catalog, code));
  const codes = codeColumn(modules, screen.fontScale);
  const labels = [...pages.study, ...pages.campus].map((page) => page.label);
  const panelWidth = menuWidth([...labels, SETTINGS_PAGE.label], screen.fontScale);
  const estimatedRows = menuRows(names, panelWidth, screen.fontScale, codes, settings.menuModulesOpen, labels);
  const rows = drawn && drawn.rows.length === estimatedRows.length ? drawn.rows : estimatedRows;
  const line = drawn?.line ?? bodyLine(screen.fontScale);
  const placed = menuPlacement({ width: panelWidth, rows, line }, window, insets, {
    right: bar.right,
    bottom: bar.bottom,
    size: NAV_FOOTPRINT,
  });

  // Render inside a transparent Modal so Android tablets get native OS focus containment, focus restoration, and hardware Back
  // (`onRequestClose`), while Web/Windows combines Modal with `useDialogFocus` and `useEscape`.
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      accessibilityLabel="Seiten"
      onRequestClose={onClose}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          importantForAccessibility="no"
          tabIndex={-1}
          onPress={onClose}
        />
        <View
          ref={panelRef}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[
            styles.panel,
            {
              right: placed.right,
              bottom: placed.bottom,
              width: placed.width,
              maxHeight: placed.height,
              backgroundColor: floatSurface(theme),
              borderColor: colors.border,
              boxShadow: floatShadow(theme, "panel"),
            },
          ]}
        >
          <PageMenuList container={RADIUS.menu} width={placed.width} onOpen={onOpen} onMeasure={setDrawn} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    width: NAV_FOOTPRINT,
    height: NAV_FOOTPRINT,
    borderRadius: NAV_FOOTPRINT / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    position: "absolute",
    borderRadius: RADIUS.menu,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  sheetWrap: { flex: 1 },
  beside: { flex: 1 },
  sheet: {
    maxHeight: "80%",
    borderTopLeftRadius: SYSTEM_RADIUS.sheet,
    borderTopRightRadius: SYSTEM_RADIUS.sheet,
    paddingTop: SPACE.s,
  },
});
