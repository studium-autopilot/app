import { BottomSheet, Button, HStack, Host, Image } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonStyle,
  contentShape,
  frame,
  glassEffect,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import { openPage } from "../../runtime/navigation";
import { listenKeys } from "../../runtime/usePageKeys";
import { ICON, NAV_BUTTON, navBar, RADIUS, useLayout, usePosterUp, useReduceMotion, useTheme } from "../../ui";
import { floatShadow, POSTER_MENU } from "./floatLook";
import { GLASS, glassTint } from "./glass";
import { menuOpenIn, type MenuOpen } from "./menuOpen";
import { PageMenu } from "./PageMenu.ios";
import { useMeasuredRows } from "./useMeasuredRows.ios";

/** The ≡ button, inside a 2 pt rim of glass: 50 pt across. */
const BUTTON = NAV_BUTTON;

/**
 * Where the ≡ button sits: `top` is the button's top above the screen's bottom, `clear` where a page's last row ends so that ≡
 * covers none of it; a page that fills the screen ends there.
 */
export function useNavBar() {
  const insets = useSafeAreaInsets();
  // Its own distance, not the page margin: on an iPhone the page runs 8 pt from the edge, the button stays 16 pt in.
  const { edge } = useLayout();
  return { right: insets.right + edge, ...navBar(insets.bottom, edge) };
}

/**
 * ≡ at the bottom right of every page, on every device, where the hand is: the list of pages (a glass panel right above the
 * button on iPad, `MenuPanel`, a sheet on iPhone and in a narrow window), Einstellungen among its pages (Philip, 11.11.:
 * "Settings doesn't need own icon"). Native SwiftUI, so the button is the system's glass. It floats over the content with nothing
 * behind it across the width (Philip, 13.11.: "Black bar at the bottom of all screens need to be removed"); its own surface and
 * shadow keep it legible over any page. While the panel is open, VoiceOver stays in it and ≡, and its escape gesture closes it.
 * The list is open in the layout it was opened in: a window that turns from regular to compact width (or back) closes it,
 * rather than the other form, or the first again on the way back, popping up by itself (`menuOpenIn`).
 */
export function NavControls() {
  const theme = useTheme();
  const { colors, scheme } = theme;
  const { regular } = useLayout();
  const bar = useNavBar();
  const poster = usePosterUp();
  const screen = useWindowDimensions();
  // Open only in the layout it was opened in (`menuOpenIn`): a change of layout closes it, during this render already.
  const [state, setState] = useState<MenuOpen>({ regular, open: false });
  const now = menuOpenIn(state, regular);
  if (now !== state) setState(now);
  const open = now.open;
  const reduceMotion = useReduceMotion();
  // The list's rows as drawn, kept here while the panel is closed, so it opens again on them (`useMeasuredRows`).
  const measured = useMeasuredRows();
  // The window as this layer lays it out, the one ≡ is placed in: the panel is placed in the same numbers.
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  // Tinted glass: ≡ stands on its own disc and keeps the glass's rim and its response to a touch.
  const glass = GLASS
    ? glassEffect({
        glass: { variant: "regular", interactive: true, tint: poster ? POSTER_MENU.surface : glassTint(theme) },
        shape: "capsule",
      })
    : background({ type: "material", material: "regular" }, shapes.capsule());
  const show = (shown: boolean) => setState({ regular, open: shown });
  const close = () => show(false);
  const go = (href: string) => {
    close();
    openPage(href);
  };
  // A field's keyboard goes as the list comes: the panel stands above ≡, where an open keyboard would cover it, and choosing a
  // page leaves the field anyway.
  const toggle = () => {
    Keyboard.dismiss();
    setState((was) => ({ regular, open: !menuOpenIn(was, regular).open }));
  };
  const menuButton = (
    <BarButton
      symbol="line.3.horizontal"
      label="Seiten und Einstellungen"
      colour={poster ? POSTER_MENU.mark : colors.text}
      onPress={toggle}
    />
  );
  const panel = regular && open;
  // The Windows app: Esc closes the panel, as a tap beside it does; the back keys leave it alone while it is open (`usePageKeys`).
  useEffect(() => {
    if (!panel || !desktopScreens()) return undefined;
    return listenKeys((press) => press.key === "Escape" && !press.repeat && (setState({ regular, open: false }), true));
  }, [panel, regular]);
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(event) => setArea(event.nativeEvent.layout)}
      role={panel ? "dialog" : undefined}
      aria-label={panel ? "Seiten" : undefined}
      aria-modal={panel}
      onAccessibilityEscape={panel ? close : undefined}
    >
      {panel ? (
        <PageMenu
          onOpen={go}
          measured={measured}
          bar={bar}
          onClose={close}
          window={area ?? screen}
          reduceMotion={reduceMotion}
        />
      ) : null}
      {poster ? null : <ButtonShadow right={bar.right} bottom={bar.bottom} />}
      <Host
        matchContents
        colorScheme={scheme}
        seedColor={colors.accentText}
        style={[styles.host, { right: bar.right, bottom: bar.bottom }]}
      >
        <HStack spacing={0} modifiers={[padding({ all: 2 }), glass]}>
          {regular ? (
            menuButton
          ) : (
            <BottomSheet isPresented={open} onIsPresentedChange={show} anchor={menuButton}>
              <PageMenu onOpen={go} measured={measured} bar={bar} />
            </BottomSheet>
          )}
        </HStack>
      </Host>
    </View>
  );
}

/**
 * A soft shadow around ≡, so it lifts off a card or a week box of its own colour as a sheet does (what floats has a
 * shadow). Drawn by React Native outside the button's circle only, so nothing darkens the glass; a SwiftUI shadow would also
 * have shadowed the ≡ symbol inside it.
 */
function ButtonShadow({ right, bottom }: { right: number; bottom: number }) {
  return <View pointerEvents="none" style={[styles.shadow, { right, bottom, boxShadow: floatShadow(useTheme()) }]} />;
}

function BarButton({
  symbol,
  label,
  colour,
  onPress,
}: {
  symbol: SFSymbol;
  label: string;
  colour: string;
  onPress: () => void;
}) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle("plain"), accessibilityLabel(label)]}>
      <Image
        systemName={symbol}
        size={ICON.bar}
        color={colour}
        modifiers={[frame({ width: BUTTON, height: BUTTON }), contentShape(shapes.circle())]}
      />
    </Button>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute" },
  // The button with its 2 pt rim, round.
  shadow: { position: "absolute", width: BUTTON + 4, height: BUTTON + 4, borderRadius: RADIUS.pill },
});
