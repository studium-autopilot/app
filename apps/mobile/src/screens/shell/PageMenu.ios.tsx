import { Divider, Group, HStack, Image, RoundedRectangle, ScrollView, Text, VStack } from "@expo/ui/swift-ui";
import {
  animation,
  Animation,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  padding,
  presentationDetents,
  presentationDragIndicator,
} from "@expo/ui/swift-ui/modifiers";
import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { usePathname } from "expo-router";
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import type { PAGES } from "../../runtime/pages";
import { menuPages, openBoard, openInMenu, SETTINGS_PAGE, STUDY_PAGES } from "../../runtime/pages";
import { ICON, NAV_FOOTPRINT, RADIUS, SPACE, SYSTEM_RADIUS, pageColours, useTheme } from "../../ui";
import { BOARD_ICONS, boardHref } from "../boards/boardText";
import { hueOf } from "../boards/useBoardColours";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import {
  bodyLine,
  codeColumn,
  MENU_PADDING,
  menuRows,
  menuWidth,
  moduleRoom,
  numberRoom,
  pageRoom,
  rowLabel,
  sheetHeight,
  type RowSpan,
} from "./menuHeight";
import { MenuPanel } from "./MenuPanel.ios";
import { menuPlacement } from "./menuPlacement";
import { pageCount, spokenModule, spokenPage, useNavCounts } from "./navCounts";
import { MENU_LEAD, MenuRow, ModuleSwatches, RowNumber } from "./PageMenuRow.ios";
import { UNFOLD_MS } from "./panelHeight";
import type { MeasuredRows } from "./useMeasuredRows.ios";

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
export function PageMenu({
  onOpen,
  measured,
  bar,
  onClose,
  window,
  reduceMotion = false,
}: {
  onOpen: (href: string) => void;
  measured: MeasuredRows;
  bar: { right: number; bottom: number };
  onClose?: () => void;
  window?: { width: number; height: number };
  reduceMotion?: boolean;
}) {
  const { colors, look } = useTheme();
  const { study, timetable, settings, boards } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, settings: s.settings, boards: s.boards }),
    shallowEqual,
  );
  const actions = useActions();
  const unfolded = settings.menuModulesOpen;
  const { today } = useNow();
  const colourOf = useModuleColour();
  const pathname = usePathname();
  const open = openInMenu(pathname);
  const activeBoard = openBoard(pathname);
  const own = boards.filter((view) => view.state === "on").map((view) => view.board);
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const counts = useNavCounts();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pages = menuPages(isOtherProgramme(study.profile));
  const names = modules.map((code) => moduleShort(study.catalog, code));
  const codes = codeColumn(modules, screen.fontScale);
  const panelWidth = menuWidth(
    [...[...pages.study, ...pages.campus, SETTINGS_PAGE].map((page) => page.label), ...own.map((board) => board.title)],
    screen.fontScale,
  );
  const listWidth = window ? panelWidth : screen.width;
  // The list's parts in its order, each a row or not (a divider), as `menuRows` counts them.
  const parts = [
    ...[...pages.study, ...pages.campus].map((page) => ({ id: page.href, row: true })),
    ...own.map((board) => ({ id: boardHref(board.id), row: true })),
    ...(modules.length
      ? [
          { id: "divider:modules", row: false },
          { id: "row:modules", row: true },
        ]
      : []),
    ...(modules.length && unfolded ? modules.map((code) => ({ id: code, row: true })) : []),
    { id: "divider:settings", row: false },
    { id: SETTINGS_PAGE.href, row: true },
  ];
  const drawn = measured(`${listWidth}:${screen.fontScale}`, parts, STUDY_PAGES[0].href);
  const rows =
    drawn.rows ??
    menuRows(names, listWidth, screen.fontScale, codes, unfolded, [
      ...[...pages.study, ...pages.campus].map((page) => page.label),
      ...own.map((board) => board.title),
    ]);
  const line = drawn.line ?? bodyLine(screen.fontScale);
  // The rows' highlight follows the curve of what the list lies in: the iPad's panel or the iPhone's sheet.
  const container = window ? RADIUS.menu : SYSTEM_RADIUS.sheet;
  // In the panel, the modules fade in or out while the rows under them move, in the time and on the curve the panel grows or
  // shrinks by (`usePanelHeight`), so those rows stay where they stand while its top moves. The sheet keeps its own way.
  const unfolding =
    window && !reduceMotion ? [animation(Animation.easeOut({ duration: UNFOLD_MS / 1000 }), unfolded)] : [];
  const number = (n: number) => (n ? <RowNumber>{n}</RowNumber> : undefined);
  const pageRow = (page: (typeof PAGES)[number] | typeof SETTINGS_PAGE) => (
    <MenuRow
      key={page.href}
      label={spokenPage(page, counts)}
      text={rowLabel(
        page.label,
        pageRoom(listWidth) - numberRoom(pageCount(page.href, counts), screen.fontScale),
        screen.fontScale,
      )}
      active={open.page === page.href}
      onPress={() => onOpen(page.href)}
      container={container}
      measure={drawn.measure(page.href)}
      measureText={drawn.measureText(page.href)}
      trailing={number(pageCount(page.href, counts))}
    >
      <Image
        systemName={page.symbol}
        size={ICON.row}
        color={open.page === page.href ? colors.accentText : colors.muted}
        modifiers={[frame({ width: MENU_LEAD })]}
      />
    </MenuRow>
  );
  const list = (
    <VStack alignment="leading" spacing={0} modifiers={[padding({ all: MENU_PADDING }), ...unfolding]}>
      {pages.study.map(pageRow)}
      {pages.campus.map(pageRow)}
      {own.map((board) => {
        const href = boardHref(board.id);
        const active = activeBoard === board.id;
        return (
          <MenuRow
            key={href}
            label={board.title}
            text={rowLabel(board.title, pageRoom(listWidth), screen.fontScale)}
            active={active}
            onPress={() => onOpen(href)}
            container={container}
            measure={drawn.measure(href)}
            measureText={drawn.measureText(href)}
          >
            <Image
              systemName={BOARD_ICONS[board.symbol]}
              size={ICON.row}
              color={pageColours(look, hueOf(board)).text}
              modifiers={[frame({ width: MENU_LEAD })]}
            />
          </MenuRow>
        );
      })}
      {modules.length ? (
        <>
          <Divider
            modifiers={[padding({ horizontal: SPACE.m, vertical: SPACE.s }), ...drawn.measure("divider:modules")]}
          />
          <MenuRow
            label={`Module ${modules.length}`}
            text="Module"
            active={!unfolded && open.module !== null}
            onPress={() => void actions.settings.setMenuModulesOpen(!unfolded)}
            container={container}
            measure={drawn.measure("row:modules")}
            measureText={drawn.measureText("row:modules")}
            expanded={unfolded}
            trailing={
              <HStack spacing={SPACE.s}>
                <RowNumber>{modules.length}</RowNumber>
                <Image
                  systemName={unfolded ? "chevron.down" : "chevron.right"}
                  size={ICON.chevron}
                  color={colors.faint}
                  modifiers={[frame({ width: 16 })]}
                />
              </HStack>
            }
          >
            <ModuleSwatches colours={modules.map(colourOf)} />
          </MenuRow>
          {unfolded
            ? modules.map((code, index) => (
                <MenuRow
                  key={code}
                  label={spokenModule(`${code} ${names[index] ?? ""}`.trim(), counts.modules.get(code) ?? 0)}
                  text={rowLabel(
                    names[index] ?? code,
                    moduleRoom(listWidth, codes) - numberRoom(counts.modules.get(code) ?? 0, screen.fontScale),
                    screen.fontScale,
                  )}
                  active={open.module === code}
                  onPress={() => onOpen(`/studium/${encodeURIComponent(code)}`)}
                  container={container}
                  measure={drawn.measure(code)}
                  measureText={drawn.measureText(code)}
                  trailing={number(counts.modules.get(code) ?? 0)}
                >
                  <RoundedRectangle
                    cornerRadius={RADIUS.cell}
                    modifiers={[foregroundStyle(colourOf(code)), frame({ width: 12, height: 12 })]}
                  />
                  <Text
                    modifiers={[
                      font({ textStyle: "footnote", weight: "semibold" }),
                      monospacedDigit(),
                      foregroundStyle(open.module === code ? colors.accentText : colors.muted),
                      fixedSize({ horizontal: true, vertical: false }),
                      frame({ minWidth: codes, alignment: "leading" }),
                    ]}
                  >
                    {code}
                  </Text>
                </MenuRow>
              ))
            : null}
        </>
      ) : null}
      <Divider
        modifiers={[padding({ horizontal: SPACE.m, vertical: SPACE.s }), ...drawn.measure("divider:settings")]}
      />
      {pageRow(SETTINGS_PAGE)}
    </VStack>
  );
  if (window && onClose) {
    const place = (spans: readonly RowSpan[]) =>
      menuPlacement({ width: panelWidth, rows: spans, line }, window, insets, {
        right: bar.right,
        bottom: bar.bottom,
        size: NAV_FOOTPRINT,
      });
    return (
      <MenuPanel
        place={place}
        rows={rows}
        drawn={drawn.rows !== null && drawn.line !== null}
        line={line}
        unfold={modules.length ? { row: pages.study.length + pages.campus.length + own.length, open: unfolded } : null}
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
    <Group
      modifiers={[
        presentationDetents([{ height: sheetHeight(rows, line, screen.height, insets.top, insets.bottom) }]),
        presentationDragIndicator("visible"),
      ]}
    >
      <ScrollView modifiers={[padding({ top: SPACE.l })]}>{list}</ScrollView>
    </Group>
  );
}
