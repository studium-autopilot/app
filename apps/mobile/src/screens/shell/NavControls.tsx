import { BottomSheet, Button, Divider, Group, HStack, Host, Image, RoundedRectangle, ScrollView, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits, accessibilityLabel, accessibilityValue, animation, Animation, background, buttonStyle, contentShape, fixedSize, font, foregroundStyle, frame, glassEffect,
  monospacedDigit, padding, presentationDetents, presentationDragIndicator, shapes,
} from "@expo/ui/swift-ui/modifiers";
import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { usePathname } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Keyboard, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshot } from "../../state/store";
import { NAV_BUTTON, NAV_FOOTPRINT, navBar } from "../../ui/layout";
import { openPage } from "../../ui/navigation";
import type { PAGES } from "../../ui/pages";
import { menuPages, openInMenu, SETTINGS_PAGE, STUDY_PAGES } from "../../ui/pages";
import { concentric, SYSTEM_RADIUS } from "../../ui/radius";
import { ICON } from "../../ui/iconSize";
import { RADIUS, SPACE, TAP } from "../../ui/theme";
import { typeset } from "../../ui/typeset";
import { listenKeys } from "../../ui/usePageKeys";
import { useLayout } from "../../ui/useLayout";
import { useReduceMotion } from "../../ui/useReduceMotion";
import { useTheme } from "../../ui/useTheme";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { floatShadow } from "./floatLook";
import { GLASS, glassTint } from "./glass";
import { bodyLine, codeColumn, MENU_PADDING, menuRows, menuWidth, moduleRoom, pageRoom, rowLabel, sheetHeight, type RowSpan } from "./menuHeight";
import { menuOpenIn, type MenuOpen } from "./menuOpen";
import { MenuPanel } from "./MenuPanel";
import { menuPlacement } from "./menuPlacement";
import { UNFOLD_MS } from "./panelHeight";
import { useMeasuredRows, type MeasuredRows, type MeasureModifiers } from "./useMeasuredRows";

/** The ≡ button, inside a 2 pt rim of glass: 50 pt across. */
const BUTTON = NAV_BUTTON;
/** A module's colour in the "Module" row: three and their gaps fill the 24 pt symbol column. */
const SWATCH = 6;
/** The pages' symbol column. */
const LEAD = 24;
/** The open page's edge: 3 pt as a selected row's, a bar inside the highlight's rounded end, `EDGE_INSET` in from it. */
const EDGE = 3;
const EDGE_HEIGHT = 20;
const EDGE_INSET = SPACE.xs;
const CLEAR = "#00000000";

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
    ? glassEffect({ glass: { variant: "regular", interactive: true, tint: glassTint(theme) }, shape: "capsule" })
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
  const menuButton = <BarButton symbol="line.3.horizontal" label="Seiten und Einstellungen" onPress={toggle} />;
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
      {panel ? <PageMenu onOpen={go} measured={measured} onClose={close} window={area ?? screen} reduceMotion={reduceMotion} /> : null}
      <ButtonShadow right={bar.right} bottom={bar.bottom} />
      <Host matchContents colorScheme={scheme} seedColor={colors.accentText} style={[styles.host, { right: bar.right, bottom: bar.bottom }]}>
        <HStack spacing={0} modifiers={[padding({ all: 2 }), glass]}>
          {regular ? (
            menuButton
          ) : (
            <BottomSheet isPresented={open} onIsPresentedChange={show} anchor={menuButton}>
              <PageMenu onOpen={go} measured={measured} />
            </BottomSheet>
          )}
        </HStack>
      </Host>
    </View>
  );
}

/**
 * A soft shadow around ≡, so it lifts off a card or a week box of its own colour as a sheet does (design.md: what floats has a
 * shadow). Drawn by React Native outside the button's circle only, so nothing darkens the glass; a SwiftUI shadow would also
 * have shadowed the ≡ symbol inside it.
 */
function ButtonShadow({ right, bottom }: { right: number; bottom: number }) {
  return <View pointerEvents="none" style={[styles.shadow, { right, bottom, boxShadow: floatShadow(useTheme()) }]} />;
}

function BarButton({ symbol, label, onPress }: { symbol: SFSymbol; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Button onPress={onPress} modifiers={[buttonStyle("plain"), accessibilityLabel(label)]}>
      <Image systemName={symbol} size={ICON.bar} color={colors.text} modifiers={[frame({ width: BUTTON, height: BUTTON }), contentShape(shapes.circle())]} />
    </Button>
  );
}

/**
 * The list of pages, one per line in every window, as iOS sidebars list their places: the study's pages, Mensa and Kontakte &
 * Orte; then the "Module" row, which unfolds the semester's modules (colour, code, short name) in place and is folded by default,
 * so the list stays short (Philip, 20.11.: the modules took more lines than all the pages); last Einstellungen, as Obsidian's
 * "Einstellungen & Hilfe" was a page in its sidebar. The sheet stood the study's pages two to a line above rows one per line,
 * which read as broken (Philip, 18.11.: "fix the two column design looks weird"). The open page or module is highlighted; a
 * module's page with the modules folded highlights "Module".
 * With `onClose` and `window` it is the iPad's panel (`MenuPanel`), else the iPhone's sheet. Both end under the last row, or,
 * where the list scrolls, halfway through a line of text (`shownHeight`), from the rows and a line as drawn (`useMeasuredRows`:
 * Heute's label, one line at every text size; every row's label for its lines), and from the estimate (`menuRows`, `bodyLine`)
 * for the first frame, before they are.
 */
function PageMenu({ onOpen, measured, onClose, window, reduceMotion = false }: {
  onOpen: (href: string) => void;
  measured: MeasuredRows;
  onClose?: () => void;
  window?: { width: number; height: number };
  reduceMotion?: boolean;
}) {
  const { colors } = useTheme();
  const { study, timetable, settings } = useSnapshot();
  const actions = useActions();
  const unfolded = settings.menuModulesOpen;
  const { today } = useNow();
  const colourOf = useModuleColour();
  const open = openInMenu(usePathname());
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bar = useNavBar();
  const pages = menuPages(isOtherProgramme(study.profile));
  const names = modules.map((code) => moduleShort(study.catalog, code));
  const codes = codeColumn(modules, screen.fontScale);
  const panelWidth = menuWidth([...pages.study, ...pages.campus, SETTINGS_PAGE].map((page) => page.label), screen.fontScale);
  const listWidth = window ? panelWidth : screen.width;
  // The list's parts in its order, each a row or not (a divider), as `menuRows` counts them.
  const parts = [
    ...[...pages.study, ...pages.campus].map((page) => ({ id: page.href, row: true })),
    ...(modules.length ? [{ id: "divider:modules", row: false }, { id: "row:modules", row: true }] : []),
    ...(modules.length && unfolded ? modules.map((code) => ({ id: code, row: true })) : []),
    { id: "divider:settings", row: false },
    { id: SETTINGS_PAGE.href, row: true },
  ];
  const drawn = measured(`${listWidth}:${screen.fontScale}`, parts, STUDY_PAGES[0].href);
  const rows = drawn.rows ?? menuRows(names, listWidth, screen.fontScale, codes, unfolded, [...pages.study, ...pages.campus].map((page) => page.label));
  const line = drawn.line ?? bodyLine(screen.fontScale);
  // The rows' highlight follows the curve of what the list lies in: the iPad's panel or the iPhone's sheet.
  const container = window ? RADIUS.menu : SYSTEM_RADIUS.sheet;
  // In the panel, the modules fade in or out while the rows under them move, in the time and on the curve the panel grows or
  // shrinks by (`usePanelHeight`), so those rows stay where they stand while its top moves. The sheet keeps its own way.
  const unfolding = window && !reduceMotion ? [animation(Animation.easeOut({ duration: UNFOLD_MS / 1000 }), unfolded)] : [];
  const pageRow = (page: (typeof PAGES)[number] | typeof SETTINGS_PAGE) => (
    <MenuRow key={page.href} label={page.label} text={rowLabel(page.label, pageRoom(listWidth), screen.fontScale)} active={open.page === page.href} onPress={() => onOpen(page.href)} container={container} measure={drawn.measure(page.href)} measureText={drawn.measureText(page.href)}>
      <Image systemName={page.symbol} size={ICON.row} color={open.page === page.href ? colors.accentText : colors.muted} modifiers={[frame({ width: LEAD })]} />
    </MenuRow>
  );
  const list = (
    <VStack alignment="leading" spacing={0} modifiers={[padding({ all: MENU_PADDING }), ...unfolding]}>
      {pages.study.map(pageRow)}
      {pages.campus.map(pageRow)}
      {modules.length ? (
        <>
          <Divider modifiers={[padding({ horizontal: SPACE.m, vertical: SPACE.s }), ...drawn.measure("divider:modules")]} />
          <MenuRow
            label={`Module ${modules.length}`}
            text="Module"
            active={!unfolded && open.module !== null}
            onPress={() => void actions.setMenuModulesOpen(!unfolded)}
            container={container}
            measure={drawn.measure("row:modules")}
            measureText={drawn.measureText("row:modules")}
            expanded={unfolded}
            trailing={
              <HStack spacing={SPACE.s}>
                <Text modifiers={[font({ textStyle: "body" }), monospacedDigit(), foregroundStyle(colors.muted)]}>{String(modules.length)}</Text>
                <Image systemName={unfolded ? "chevron.down" : "chevron.right"} size={ICON.chevron} color={colors.faint} modifiers={[frame({ width: 16 })]} />
              </HStack>
            }
          >
            <ModuleSwatches colours={modules.map(colourOf)} />
          </MenuRow>
          {unfolded
            ? modules.map((code, index) => (
                <MenuRow key={code} label={`${code} ${names[index] ?? ""}`.trim()} text={rowLabel(names[index] ?? code, moduleRoom(listWidth, codes), screen.fontScale)} active={open.module === code} onPress={() => onOpen(`/studium/${encodeURIComponent(code)}`)} container={container} measure={drawn.measure(code)} measureText={drawn.measureText(code)}>
                  <RoundedRectangle cornerRadius={RADIUS.cell} modifiers={[foregroundStyle(colourOf(code)), frame({ width: 12, height: 12 })]} />
                  <Text modifiers={[font({ textStyle: "footnote", weight: "semibold" }), monospacedDigit(), foregroundStyle(open.module === code ? colors.accentText : colors.muted), fixedSize({ horizontal: true, vertical: false }), frame({ minWidth: codes, alignment: "leading" })]}>
                    {code}
                  </Text>
                </MenuRow>
              ))
            : null}
        </>
      ) : null}
      <Divider modifiers={[padding({ horizontal: SPACE.m, vertical: SPACE.s }), ...drawn.measure("divider:settings")]} />
      {pageRow(SETTINGS_PAGE)}
    </VStack>
  );
  if (window && onClose) {
    const place = (spans: readonly RowSpan[]) => menuPlacement({ width: panelWidth, rows: spans, line }, window, insets, { right: bar.right, bottom: bar.bottom, size: NAV_FOOTPRINT });
    return (
      <MenuPanel
        place={place}
        rows={rows}
        drawn={drawn.rows !== null && drawn.line !== null}
        line={line}
        unfold={modules.length ? { row: pages.study.length + pages.campus.length, open: unfolded } : null}
        onClose={onClose}
        reduceMotion={reduceMotion}
      >
        {list}
      </MenuPanel>
    );
  }
  // One height, the list's (see sheetHeight): the list scrolls when the screen is shorter than it (iPhone landscape, larger
  // text, many modules), and the sheet then ends halfway through a line; otherwise it fits exactly.
  return (
    <Group modifiers={[presentationDetents([{ height: sheetHeight(rows, line, screen.height, insets.top, insets.bottom) }]), presentationDragIndicator("visible")]}>
      <ScrollView modifiers={[padding({ top: SPACE.l })]}>{list}</ScrollView>
    </Group>
  );
}

interface MenuRowProps {
  /** The row's name for VoiceOver (a module's with its code, as the row shows it); `text` as drawn, with the soft hyphens a narrow row needs (`rowLabel`). */
  label: string;
  text: string;
  active: boolean;
  onPress: () => void;
  /** The corner of what the list lies in: the iPad's panel or the iPhone's sheet. */
  container: number;
  /** Reports the row's height as drawn (`useMeasuredRows`). */
  measure: MeasureModifiers;
  /** Reports its label's height as drawn (`useMeasuredRows`): how many lines the row holds, and on Heute's a line of text. */
  measureText: MeasureModifiers;
  /** A row that folds others away: VoiceOver says whether they show. */
  expanded?: boolean;
  /** At the row's end, after the label. */
  trailing?: ReactElement;
  children: ReactElement | ReactElement[];
}

/** The semester's module colours, three to a line in the pages' symbol column: the "Module" row's sign for what it folds. */
function ModuleSwatches({ colours }: { colours: readonly string[] }) {
  const lines = [colours.slice(0, 3), colours.slice(3, 6)].filter((line) => line.length);
  return (
    <VStack alignment="leading" spacing={2} modifiers={[frame({ width: LEAD })]}>
      {lines.map((line, row) => (
        <HStack key={row} spacing={2}>
          {line.map((colour, index) => (
            <RoundedRectangle key={index} cornerRadius={RADIUS.mark} modifiers={[foregroundStyle(colour), frame({ width: SWATCH, height: SWATCH })]} />
          ))}
        </HStack>
      ))}
    </VStack>
  );
}

/**
 * The open page is highlighted as a selected row is everywhere: `accentSoft`, a 3 pt `accentText` edge at its start (here a short
 * bar inside the rounded highlight, clear on the other rows so every title keeps one left edge), the title in the accent.
 * The open page's highlight follows the curve of the panel or sheet it lies in, rounded at `container` (concentric,
 * `MENU_PADDING` in from its edges): a capsule on a 44 pt row. Rounded at 8 inside a ~30 corner it looked pinched (Philip, 18.11.).
 */
function MenuRow({ label, text, active, onPress, container, measure, measureText, expanded, trailing, children }: MenuRowProps) {
  const { colors } = useTheme();
  const radius = concentric(container, MENU_PADDING);
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("plain"),
        accessibilityLabel(label),
        accessibilityAddTraits(active ? ["isSelected"] : []),
        ...(expanded === undefined ? [] : [accessibilityValue(expanded ? "ausgeklappt" : "eingeklappt")]),
        ...measure,
      ]}
    >
      <HStack
        spacing={0}
        modifiers={[
          padding({ leading: EDGE_INSET, trailing: SPACE.m, vertical: SPACE.xs }),
          frame({ minHeight: TAP }),
          ...(active ? [background(colors.accentSoft, shapes.roundedRectangle({ cornerRadius: radius }))] : []),
          contentShape(shapes.rectangle()),
        ]}
      >
        <RoundedRectangle cornerRadius={EDGE / 2} modifiers={[foregroundStyle(active ? colors.accentText : CLEAR), frame({ width: EDGE, height: EDGE_HEIGHT })]} />
        {/* The symbol and the title SPACE.m in from the highlight's edge, as before the edge. */}
        <HStack spacing={SPACE.m} modifiers={[padding({ leading: SPACE.m - EDGE_INSET - EDGE })]}>
          {children}
          <Text modifiers={[font({ textStyle: "body", weight: active ? "semibold" : "medium" }), foregroundStyle(active ? colors.accentText : colors.text), ...measureText]}>{typeset(text)}</Text>
        </HStack>
        <Spacer minLength={0} />
        {trailing ? <HStack modifiers={[padding({ leading: SPACE.m })]}>{trailing}</HStack> : null}
      </HStack>
    </Button>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute" },
  // The button with its 2 pt rim, round.
  shadow: { position: "absolute", width: BUTTON + 4, height: BUTTON + 4, borderRadius: RADIUS.pill },
});
