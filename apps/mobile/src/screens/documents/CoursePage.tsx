import { lineRuns, type PageBlock, type PageLines, type UnitLinks } from "@studium-autopilot/uni";
import { Fragment } from "react";
import { Linking, StyleSheet, View, type ViewStyle } from "react-native";
import type { ChangeInfo, CoursePage } from "../../state/documents";
import { Button, Card, Section, SPACE, type TextVariant, Txt, typeset, useLayout, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { cellDates, cellRuns, cellText, PASSWORD_LINE, rowRuns, weekRows } from "./courseWeek";
import { RunsText } from "./PageLinkText";
import { PageSections } from "./PageSections";
import { ThisWeek } from "./ThisWeek";

/** This week's rows of a page's tables, by table block, to tint them. */
export type WeekRows = ReadonlyMap<PageBlock, ReadonlySet<number>>;

const NO_WEEK: WeekRows = new Map();

/** What a teacher wrote on a folder's or content page's own page, laid out as the course page is. */
export function PageText({ blocks, change }: { blocks: readonly PageBlock[]; change: ChangeInfo | null }) {
  const { today } = useNow();
  return <PageSections key={change?.id ?? ""} blocks={blocks} change={change} today={today} week={NO_WEEK} />;
}

const openInIlias = (url: string) => void Linking.openURL(url);

/**
 * The course page: what teachers wrote in ILIAS above the files (week plan, room changes, how the exam works), on the module's
 * page and in a folder of a course without a module. A long page reads as one row per section, an edit the student hasn't seen
 * marked until expanded (`PageSections`). Tables keep their columns from tablet width on and become one block per row on a
 * phone. Links in the text are tappable where they stand (`RunsText`); "In ILIAS öffnen" leads to the page itself. The rows of a
 * week plan that name this week are tinted; `withWeek` puts their rows on top ("Diese Woche", `ThisWeek`), where the
 * page shows no week of its own. Several courses each stand under their name with their own link.
 */
export function CoursePages({ pages, withWeek = false }: { pages: readonly CoursePage[]; withWeek?: boolean }) {
  return (
    <>
      {pages.map((page, index) =>
        pages.length > 1 ? (
          <CourseSection key={index} page={page} withWeek={withWeek} />
        ) : (
          <PageView key={index} page={page} withWeek={withWeek} />
        ),
      )}
    </>
  );
}

/** One of several courses of a module: its name and its own link to ILIAS above its page. */
function CourseSection({ page, withWeek }: { page: CoursePage; withWeek: boolean }) {
  const url = page.iliasUrl;
  return (
    <Section>
      <View style={styles.courseHead}>
        <Txt variant="rowTitle" style={styles.flex}>
          {page.courseName}
        </Txt>
        {url ? <Button label="In ILIAS öffnen" icon="safari" small onPress={() => openInIlias(url)} /> : null}
      </View>
      <PageView page={page} withWeek={withWeek} />
    </Section>
  );
}

/** One course's page by its sections, this week's rows on top when asked. */
function PageView({ page, withWeek }: { page: CoursePage; withWeek: boolean }) {
  const { today } = useNow();
  return (
    <Section>
      {withWeek ? <ThisWeek page={page} /> : null}
      <PageSections
        key={page.change?.id ?? ""}
        blocks={page.blocks}
        change={page.change}
        today={today}
        week={weekRows(page)}
      />
    </Section>
  );
}

export function Blocks({ blocks, week }: { blocks: readonly PageBlock[]; week: WeekRows }) {
  return (
    <Section>
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} week={week} />
      ))}
    </Section>
  );
}

function BlockView({ block, week }: { block: PageBlock; week: WeekRows }) {
  switch (block.kind) {
    case "heading":
      return <Lines lines={block.lines} links={block.links} variant={block.level === 1 ? "section" : "rowTitle"} />;
    case "paragraph":
      return <Lines lines={block.lines} links={block.links} />;
    case "list":
      return (
        <View style={styles.list}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.item}>
              <Txt tone="muted">•</Txt>
              <View style={styles.flex}>
                <Lines lines={item} links={block.links?.[index]} />
              </View>
            </View>
          ))}
        </View>
      );
    case "table":
      return <Table rows={block.rows} links={block.links} thisWeek={week.get(block)} />;
    case "box":
      return (
        <Card>
          <Blocks blocks={block.blocks} week={week} />
        </Card>
      );
  }
}

interface LinesProps {
  lines: PageLines;
  links?: UnitLinks;
  variant?: TextVariant;
  tone?: "text" | "muted";
  tabular?: boolean;
  /** Sets a run's text for the screen (a table's dates). */
  shown?: (text: string) => string;
}

/** Lines as ILIAS breaks them, their links tappable; a cut-out password reads as a muted note. */
function Lines({ lines, links, variant = "body", tone = "text", tabular, shown }: LinesProps) {
  return (
    <Txt variant={variant} tone={tone} tabular={tabular} selectable>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 ? "\n" : null}
          {line === null ? (
            <Txt variant={variant} tone="muted">
              {PASSWORD_LINE}
            </Txt>
          ) : (
            <RunsText runs={lineRuns(line, index, links)} shown={shown} />
          )}
        </Fragment>
      ))}
    </Txt>
  );
}

/**
 * Estimated width in points at body size with tabular digits (measured: a digit 10.3, a period 4.5, "Blatt 10" 57). Letters
 * count as wide ones (an "m" is 14), so a short column rather keeps a little room than wraps.
 */
const bodyWidth = (text: string) =>
  [...text].reduce((sum, char) => sum + (/\d/.test(char) ? 10.5 : /[\s.,:;/()-]/.test(char) ? 5 : 8.5), 0);
/** A head is a bold 12 pt label ("Woche" measured 38.5). */
const HEAD_CHAR = 8;
/** Columns whose longest line is at most this long keep the width of their text. */
const SHORT_COLUMN = 14;

type Rows = readonly (readonly PageLines[])[];
type TableLinks = readonly (readonly UnitLinks[])[];

const textsOf = (lines: PageLines) => lines.map((line) => line ?? PASSWORD_LINE);

/**
 * Short columns ("Woche", "Datum", "Übung") as wide as their text, the rest shared by the long ones, as in the Files app's list
 * (name wide, date at the edge). Without a long column the widest one takes the rest, so the table still fills the card. A
 * column of numbers ("Woche") is right-aligned.
 */
function columnStyles(rows: Rows): ViewStyle[] {
  const [head = [], ...body] = rows;
  const columns = Array.from({ length: Math.max(0, ...rows.map((row) => row.length)) }, (_, column) => {
    const heads = textsOf(head[column] ?? []);
    const cells = body.flatMap((row) => textsOf(row[column] ?? []));
    return { heads, cells, longest: Math.max(0, ...[...heads, ...cells].map((text) => text.length)) };
  });
  const flexAt = columns.findIndex((column) => column.longest === Math.max(...columns.map((other) => other.longest)));
  return columns.map(({ heads, cells, longest }, index) => {
    const size =
      longest > SHORT_COLUMN || index === flexAt
        ? { flex: Math.min(2.5, Math.max(1, longest / 12)) }
        : { width: Math.max(0, ...heads.map((text) => text.length * HEAD_CHAR), ...cells.map(bodyWidth)) + SPACE.xs };
    const numeric = cells.length > 0 && cells.every((text) => /^\d+$/.test(text));
    // Right-aligned numbers sit close to the next column ("10 14.12.2026"): a little more room after them.
    return numeric ? { ...size, alignItems: "flex-end", marginRight: SPACE.xs } : size;
  });
}

/** `thisWeek`: the rows to tint, by their index in `rows` (the head is 0); `links` by row and cell as `rows`. */
function Table({
  rows,
  links,
  thisWeek,
}: {
  rows: Rows;
  links: TableLinks | undefined;
  thisWeek: ReadonlySet<number> | undefined;
}) {
  const { regular } = useLayout();
  const { today } = useNow();
  const { colors } = useTheme();
  const [head = [], ...body] = rows;
  const headOf = (column: number) => cellText(head[column] ?? []);
  const tint = (row: number) => (thisWeek?.has(row) ? { backgroundColor: colors.accentSoft } : null);
  if (!regular) {
    // A phone: one card, each row one line under the last (`rowLine`), this week's tinted; a card per row took about 120 pt
    // a week, a semester's plan over three screens.
    return (
      <Card flush>
        {body.map((row, index) => (
          <View
            key={index}
            style={[
              styles.phoneRow,
              index > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null,
              tint(index + 1),
            ]}
          >
            <Txt tabular selectable>
              <RunsText
                runs={rowRuns(
                  row.map((cell, column) => ({
                    head: headOf(column),
                    runs: cellRuns(cell, links?.[index + 1]?.[column]),
                  })),
                  today,
                )}
                shown={typeset}
              />
            </Txt>
          </View>
        ))}
      </Card>
    );
  }
  const columns = columnStyles(rows);
  return (
    <Card flush>
      {rows.map((row, index) => (
        <View
          key={index}
          style={[
            styles.tableRow,
            index > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null,
            tint(index),
          ]}
        >
          {columns.map((style, column) => (
            <View key={column} style={[styles.cell, style]}>
              <Lines
                lines={row[column] ?? []}
                links={links?.[index]?.[column]}
                shown={(text) => cellDates(text, today)}
                variant={index === 0 ? "label" : "body"}
                tone={index === 0 ? "muted" : "text"}
                tabular
              />
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  courseHead: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  list: { gap: SPACE.xs },
  item: { flexDirection: "row", gap: SPACE.s },
  phoneRow: { paddingHorizontal: SPACE.m, paddingVertical: SPACE.s },
  tableRow: { flexDirection: "row", paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, gap: SPACE.m },
  cell: { minWidth: 0 },
});
