import {
  boardLog,
  byDate,
  chartPoints,
  dayCounts,
  sameFigure,
  tickedItems,
  weekday,
  type Board,
  type BoardBlock,
  type BoardEntry,
  type ChartBlock,
  type ChecklistBlock,
  type DaysBlock,
  type FiguresBlock,
  type IsoDate,
  type LogBlock,
} from "@studium-autopilot/core";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useActions } from "../../state/store";
import {
  Card,
  count,
  DayBars,
  DayHeatmap,
  DenseRow,
  LineChart,
  MenuButton,
  ProgressBar,
  RowGroup,
  showActionSheet,
  SPACE,
  TAP,
  Tile,
  TileGrid,
  Txt,
  useLayout,
  useToast,
} from "../../ui";
import { heatLevel, heatmapDay } from "../learning/cardStatsModel";
import { amount, bucketName, chartValue, entryText, figureText, perBucket, pointText } from "./boardText";
import { LogForm } from "./LogForm";
import type { BoardColours } from "./useBoardColours";

interface BlockProps<B> {
  board: Board;
  block: B;
  entries: readonly BoardEntry[];
  today: IsoDate;
  colours: BoardColours;
  /** A page still proposed: shown as it will be, nothing to record. */
  preview: boolean;
}

const HEATMAP_DAYS = 26 * 7;
/** The web's way to take a part out of the keyboard's and a screen reader's reach. */
const INERT = Platform.OS === "web" ? { inert: true } : {};
const ENTRIES_SHOWN = 3;
/** A menu's 44 pt target reaches into the card's padding, so the label line stays as high as any other card's. */
const MENU_ROOM = -(TAP - 20) / 2;

export function BlockView(props: BlockProps<BoardBlock>) {
  const { block } = props;
  switch (block.kind) {
    case "figures":
      return <Figures {...props} block={block} />;
    case "chart":
      return <Chart {...props} block={block} />;
    case "days":
      return <Days {...props} block={block} />;
    case "log":
      return <Log {...props} block={block} />;
    case "checklist":
      return <Checklist {...props} block={block} />;
    case "text":
      return (
        <Card>
          <Txt>{block.text}</Txt>
        </Card>
      );
  }
}

/** How tall a block stands, in lines of text, for the split into columns. An estimate, so no card changes sides as entries come in. */
export function blockLines(board: Board, block: BoardBlock): number {
  if (block.kind === "checklist") return 2 + 2 * block.items.length;
  if (block.kind === "log") return 4 + 3 * (boardLog(board, block.log)?.fields.length ?? 0) + 2 * ENTRIES_SHOWN;
  return { figures: 5, chart: 9, days: 8, text: 4 }[block.kind];
}

/** What the page's field on top says already isn't said again. */
const besideLead = (board: Board, block: FiguresBlock) =>
  block.items.filter((figure) => !board.headline || !sameFigure(board.headline, figure));

/** Whether a block has anything to show: figures that only repeat the page's headline don't. */
export const blockShows = (board: Board, block: BoardBlock): boolean =>
  block.kind !== "figures" || besideLead(board, block).length > 0;

/** Two tiles a row; an odd first one across the whole row, so none stands beside an empty place. */
function Figures({ board, block, entries, today, colours }: BlockProps<FiguresBlock>) {
  const { regular } = useLayout();
  const tiles = besideLead(board, block).map((figure, i) => {
    const text = figureText(board, figure, entries, today);
    return (
      <Tile
        key={i}
        label={figure.label}
        labelWraps
        value={text.value}
        sub={text.sub}
        bar={text.bar}
        page={colours.page}
        highlight={text.over ? "warn" : undefined}
      />
    );
  });
  const lead = tiles.length % 2;
  return (
    <View style={{ gap: regular ? SPACE.m : SPACE.s }}>
      {lead ? <TileGrid columns={1}>{tiles.slice(0, 1)}</TileGrid> : null}
      {tiles.length > lead ? <TileGrid columns={2}>{tiles.slice(lead)}</TileGrid> : null}
    </View>
  );
}

function Chart({ board, block, entries, today, colours }: BlockProps<ChartBlock>) {
  const log = boardLog(board, block.log);
  const options = log?.fields.find((field) => field.id === block.split)?.options ?? [];
  // It opens on what was recorded last.
  const latest = byDate(entries.filter((entry) => entry.log === block.log)).at(-1)?.values[block.split ?? ""];
  const [picked, setPicked] = useState<string | null>(null);
  const option = options.length ? (picked ?? (typeof latest === "string" ? latest : options[0]!)) : undefined;
  const points = chartPoints(block, entries, today, option);
  const recorded = points.filter((point) => point.value !== null);
  const accessory =
    option !== undefined ? (
      <View style={{ marginVertical: MENU_ROOM }}>
        <MenuButton
          label={block.title}
          value={option}
          options={options.map((name) => ({ key: name, label: name }))}
          onChange={setPicked}
        />
      </View>
    ) : null;
  const last = recorded.at(-1);
  const chart = (() => {
    if (!last || recorded.every((point) => point.value === 0))
      return <Txt tone="muted">Hier steht der Verlauf, sobald du etwas eingetragen hast.</Txt>;
    const values = points.map((point) => point.value ?? 0);
    const shared = {
      // Another option is another chart: its pick starts over.
      key: option,
      title: perBucket(block.by),
      values,
      color: ((log && block.split && colours.option(log, block.split, option)) || colours.page).mark,
      describe: (i: number) => pointText(board, block, points[i]!),
    };
    if (block.shape === "line")
      return (
        <LineChart
          {...shared}
          key={shared.key}
          summary={`zuletzt ${chartValue(board, block, last.value)}`}
          scale={(value) => amount(value)}
          ends={[bucketName(block.by, points[0]!.start), bucketName(block.by, last.start)]}
        />
      );
    return (
      <DayBars
        {...shared}
        key={shared.key}
        height={96}
        summary={`${block.by === "day" ? "heute" : block.by === "week" ? "diese Woche" : "dieser Monat"} ${chartValue(board, block, points.at(-1)!.value)}`}
        axis={[0, Math.floor(points.length / 2)].map((index) => ({
          index,
          text: bucketName(block.by === "week" ? "day" : block.by, points[index]!.start),
        }))}
      />
    );
  })();
  return (
    <Card label={block.title} accessory={accessory}>
      {chart}
    </Card>
  );
}

function Days({ block, entries, today, colours }: BlockProps<DaysBlock>) {
  const values = dayCounts(entries, block.log, today, HEATMAP_DAYS);
  const from = (weeks: number) => values.slice(-weeks * 7).filter((n) => n > 0).length;
  return (
    <Card label={block.title}>
      <DayHeatmap
        title={perBucket("day")}
        values={values}
        weekday={weekday(today)}
        color={colours.page.mark}
        level={heatLevel}
        dayOf={(weeks, column, row) => heatmapDay(weeks, weekday(today), values.length, column, row)}
        describe={(index) => count(values[index] ?? 0, "Eintrag", "Einträge")}
        summary={(weeks) => `${count(from(weeks), "Tag", "Tage")} in ${count(weeks, "Woche", "Wochen")}`}
      />
    </Card>
  );
}

function Log({ board, block, entries, today, colours, preview }: BlockProps<LogBlock>) {
  const actions = useActions();
  const toast = useToast();
  const { pad } = useLayout();
  const [all, setAll] = useState(false);
  const log = boardLog(board, block.log);
  if (!log) return null;
  const made = byDate(entries.filter((entry) => entry.log === log.id)).reverse();
  const shown = all ? made : made.slice(0, ENTRIES_SHOWN);
  const remove = (entry: BoardEntry) =>
    showActionSheet(
      { options: ["Eintrag löschen", "Abbrechen"], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (choice) => {
        if (choice !== 0) return;
        void actions.boards.deleteBoardEntry(board.id, entry.id);
        toast({
          text: "Eintrag gelöscht.",
          action: { label: "Rückgängig", onPress: () => void actions.boards.restoreBoardEntry(board.id, entry) },
        });
      },
    );
  return (
    <Card label={log.title} flush>
      <View
        style={{ paddingHorizontal: pad, paddingTop: SPACE.xs, paddingBottom: pad }}
        // Nothing to fill in yet: not by touch, VoiceOver or a keyboard.
        pointerEvents={preview ? "none" : "auto"}
        accessibilityElementsHidden={preview}
        importantForAccessibility={preview ? "no-hide-descendants" : "auto"}
        {...(preview ? INERT : {})}
      >
        <LogForm board={board.id} log={log} entries={entries} today={today} colours={colours} />
      </View>
      {made.length ? (
        <RowGroup bare>
          {shown.map((entry) => {
            const { title, meta } = entryText(log, entry);
            return (
              <DenseRow
                key={entry.id}
                title={title}
                meta={meta}
                date={{ date: entry.date, color: colours.entry(log, entry).mark }}
                onPress={() => remove(entry)}
              />
            );
          })}
          {made.length > ENTRIES_SHOWN ? (
            <DenseRow
              title={
                all ? "Weniger anzeigen" : count(made.length - ENTRIES_SHOWN, "weiterer Eintrag", "weitere Einträge")
              }
              dimmed
              end={{ kind: "disclosure", open: all }}
              onPress={() => setAll(!all)}
            />
          ) : null}
        </RowGroup>
      ) : null}
    </Card>
  );
}

function Checklist({ board, block, entries, today, colours, preview }: BlockProps<ChecklistBlock>) {
  const actions = useActions();
  const { pad } = useLayout();
  const ticked = tickedItems(block, entries, today);
  const again = block.repeat === "daily" ? "heute" : block.repeat === "weekly" ? "diese Woche" : "";
  return (
    <Card
      label={block.title}
      flush
      accessory={
        <Txt variant="meta" tone="muted" tabular>
          {`${ticked.size} von ${block.items.length} ${again}`.trim()}
        </Txt>
      }
    >
      <View style={{ paddingHorizontal: pad, paddingBottom: SPACE.s }}>
        <ProgressBar share={ticked.size / block.items.length} color={colours.page.mark} />
      </View>
      <RowGroup bare>
        {block.items.map((item) => {
          const checked = ticked.has(item.id);
          const toggle = () => void actions.boards.setBoardTick(board.id, block.id, item.id, !checked);
          return (
            <DenseRow
              key={item.id}
              title={item.text}
              dimmed={checked}
              strike={checked}
              end={{ kind: "check", checked, label: item.text, ...(preview ? {} : { onToggle: toggle }) }}
              onPress={preview ? undefined : toggle}
            />
          );
        })}
      </RowGroup>
    </Card>
  );
}
