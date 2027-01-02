/**
 * What Windows' widget board gets (`apps/desktop/src/widgets`): the iOS widgets' own entries (`timeline.ts`) as Adaptive Cards, so the
 * words and the moments are the phones'. A widget has one layout (`template`) and per entry what stands in it; the board picks the entry
 * for now, fills the one into the other and picks light or dark itself. Its medium size is as tall as two of the iPhone's, so Heute has its deadline
 * under the sessions and not beside them. Nobody may offer the board's small size: Windows puts such a widget on the lock screen.
 */
import type { WidgetSnapshot } from "@studium-autopilot/core";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { joinParts } from "../src/ui/text";
import type { ColourSet } from "../src/ui/tokens";
import type { DueItem, LearnProps, NextProps, SwatchKey, TodayProps, WeekProps, WidgetColours } from "./props";
import { SMALLEST_SIZES, type WidgetSizes } from "./size";
import { type TimelineEntry, widgetTimelines, withEnds } from "./timeline";
import { type Measure, weekDrawing, weekWords } from "./weekDrawing";

type Json = string | number | boolean | Json[] | { [key: string]: Json };
type Data = { [key: string]: Json };

export interface WindowsWidget {
  template: Data;
  /** In the order of their times (`at`, `minute`); the last says that the app has to be opened. */
  data: { entries: Data[] };
}

export type WindowsWidgets = Record<"next" | "today" | "week" | "learn", WindowsWidget>;

/** One line of any length: the board breaks its texts itself. */
const WIDE = 4000;
/** How many deadlines and exams "Nächste Frist" lists: the board's medium card has room for three. */
const DEADLINES = 3;
/** In the board's large size (300 × 462), less the line it puts the app's name in. */
const WEEK = { width: 300, height: 414 };
/** A row of Heute has the card's width (268) less its bar; three rows, as on the phones. */
const SIZES: WidgetSizes = {
  ...SMALLEST_SIZES,
  small: { width: WIDE, height: WIDE },
  medium: { width: 300, height: SMALLEST_SIZES.medium.height, tile: { width: WIDE, height: WIDE } },
  large: WEEK,
  deadlines: DEADLINES,
};

const link = (route: string) => `studiumautopilot:/${route}`;
const picture = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const byTheme = (colours: WidgetColours, of: (scheme: WidgetColours["light"]) => string): Data => ({
  light: picture(of(colours.light)),
  dark: picture(of(colours.dark)),
});
/** A colour as the board takes one: a picture, laid over an area. */
const area = (colours: WidgetColours, swatch: SwatchKey, part: "fill" | "edge") =>
  byTheme(
    colours,
    (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${c.swatches[swatch][part]}"/></svg>`,
  );

/** A moment as the template can count it (UTC): 202701021630. */
const minute = (date: Date) => Number(date.toISOString().replace(/\D/g, "").slice(0, 12));
/**
 * The entry for now, looked up when the board draws the card: it can draw one it has had since yesterday without asking for a new one
 * (`Renew` in `apps/desktop/src/widgets/Program.cs`).
 */
const NOW = "${last(where(entries, entry, entry.at <= int(formatDateTime(utcNow(), 'yyyyMMddHHmm'))))}";

const themed = (name: string) => `\${if($host.hostTheme == 'dark', ${name}.dark, ${name}.light)}`;
const ground = (name: string): Data => ({ backgroundImage: { url: themed(name), fillMode: "Repeat" } });
/** A text as it is: `TextBlock` would read a title's "*" and "_" as markup. */
const words = (...inlines: Data[]): Data => ({
  type: "RichTextBlock",
  spacing: "None",
  inlines: inlines.map((inline) => ({ type: "TextRun", ...inline })),
});
const open = (target: string): Data => ({
  selectAction: { type: "Action.Execute", verb: "open", title: "${opens}", data: { link: target } },
});
const card = (...body: Data[]): Data => ({
  type: "AdaptiveCard",
  $data: NOW,
  $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
  version: "1.5",
  ...open("${link}"),
  body,
});
/** `items` beside a bar in the colour `edge`. */
const barred = (items: Data[], more: Data = {}): Data => ({
  type: "ColumnSet",
  spacing: "Small",
  columns: [
    { type: "Column", width: "4px", ...ground("edge"), items: [words({ text: " " })] },
    { type: "Column", width: "stretch", spacing: "Small", items },
  ],
  ...more,
});
/** Room of `height` pixels: a container with a picture behind it has no margin of its own. */
const room = (height: number): Data => ({
  type: "Image",
  spacing: "None",
  width: "1px",
  height: `${height}px`,
  url: picture('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
});
const side: Data = { type: "Column", width: "10px", items: [words({ text: " " })] };
const only = (condition: string, block: Data): Data => ({ $when: `\${${condition}}`, ...block });
/** The sentence that stands alone: nothing due, no sessions, or the app has to be opened. */
const SENTENCE = only("sentence != ''", { ...words({ text: "${sentence}", isSubtle: true }), spacing: "Small" });

const DUE: Data[] = [
  only("label != ''", words({ text: "${label}", size: "Small", weight: "Bolder", isSubtle: true })),
  words({ text: "${title}", size: "Large", weight: "Bolder" }),
  { ...words({ text: "${day}", size: "ExtraLarge" }), spacing: "Small" },
  words({ text: "${meta}", isSubtle: true }),
  only("note != ''", words({ text: "${note}", size: "Small", weight: "Bolder" })),
];

const NEXT = card(
  { type: "Container", items: [{ $data: "${due}", ...barred(DUE) }] },
  {
    type: "Container",
    spacing: "Medium",
    items: [
      barred(
        [words({ text: "${title}", weight: "Bolder" }), words({ text: "${when}", size: "Small", isSubtle: true })],
        { $data: "${later}", ...open("${link}") },
      ),
    ],
  },
  SENTENCE,
);

const TODAY = card(
  only("heading != ''", words({ text: "${heading}", weight: "Bolder" })),
  {
    type: "Container",
    spacing: "None",
    items: [
      barred(
        [
          words(
            { text: "${time}", weight: "Bolder" },
            only("detail != ''", {
              text: "  ${detail}",
              size: "Small",
              isSubtle: "${!flagged}",
              color: "${if(flagged, 'Warning', 'Default')}",
            }),
          ),
          words({ text: "${title}", size: "Small", isSubtle: true, strikethrough: "${struck}" }),
        ],
        { $data: "${sessions}" },
      ),
    ],
  },
  only("more != ''", { ...words({ text: "${more}", size: "Small", isSubtle: true }), spacing: "Small" }),
  SENTENCE,
  {
    type: "Container",
    spacing: "Medium",
    items: [
      {
        $data: "${due}",
        type: "Container",
        ...ground("fill"),
        ...open("${link}"),
        items: [
          room(8),
          {
            type: "ColumnSet",
            spacing: "None",
            columns: [
              side,
              {
                type: "Column",
                width: "stretch",
                spacing: "None",
                items: [
                  words({ text: "${label}", size: "Small", weight: "Bolder", isSubtle: true }),
                  words({ text: "${title}", weight: "Bolder" }),
                  words({ text: "${when}", size: "Small" }),
                ],
              },
              { ...side, spacing: "None" },
            ],
          },
          room(8),
        ],
      },
    ],
  },
  only("noDeadline != ''", { ...words({ text: "${noDeadline}", size: "Small", isSubtle: true }), spacing: "Medium" }),
);

const WEEK_CARD = card(
  only("heading != ''", words({ text: "${heading}", size: "Small", isSubtle: true })),
  SENTENCE,
  only("sentence == ''", { type: "Image", spacing: "Small", size: "Stretch", url: themed("grid"), altText: "${alt}" }),
);

const LEARN = card(
  SENTENCE,
  only("value != ''", { ...words({ text: "${value}", size: "ExtraLarge", weight: "Bolder" }), spacing: "Small" }),
  only("cards != ''", words({ text: "${cards}" })),
  only("progress != ''", { ...words({ text: "${progress}", isSubtle: true }), spacing: "Small" }),
);

/** The board writes the widget's name over each card, so a heading that only repeats it goes. */
const unlessNamed = (heading: string, name: string) => (heading === name ? "" : heading);
const flat = (title: string) => title.replace(/\n/g, " ");

function due(item: DueItem, colours: WidgetColours): Data {
  const { swatch, label, day, meta, note, route } = item;
  return {
    ...{ label, title: flat(item.title), day, meta, note, link: link(route), opens: "Termin öffnen" },
    when: joinParts(day, meta, note),
    edge: area(colours, swatch, "edge"),
    fill: area(colours, swatch, "fill"),
  };
}

/** The first as large as on the phones, the ones after it on two lines, each with its kind: "Prüfung · Mi 18.11. · in 9 Tagen". */
const next = ({ items, empty, outdated, colours }: NextProps): Data => ({
  due: items.slice(0, 1).map((item) => ({ ...due(item, colours), label: unlessNamed(item.label, "Nächste Frist") })),
  later: items.slice(1).map((item) => {
    const row = due(item, colours);
    return { ...row, when: joinParts(item.label.replace("Nächste ", ""), row.when as string) };
  }),
  sentence: outdated ?? (items.length ? "" : empty),
  link: link(items[0]?.route ?? "/termine"),
  opens: "Termine öffnen",
});

const today = ({ heading, more, sessions, empty, deadline, noDeadline, colours }: TodayProps): Data => ({
  ...{ heading: unlessNamed(heading, "Heute"), more, link: link("/"), opens: "Heute öffnen" },
  noDeadline: deadline.length ? "" : noDeadline,
  sentence: sessions.length ? "" : empty,
  sessions: sessions.map(({ time, detail, title, flagged, struck, swatch }) => ({
    ...{ time, detail, title, flagged, struck },
    edge: area(colours, swatch, "edge"),
  })),
  due: deadline.map((item) => due(item, colours)),
});

const week =
  (measure?: Measure) =>
  (props: WeekProps): Data => ({
    ...{
      heading: joinParts(unlessNamed(props.heading, "Woche"), props.weekLabel),
      link: link("/"),
      opens: "Heute öffnen",
    },
    sentence: props.empty,
    ...(props.empty
      ? {}
      : { alt: weekWords(props), grid: byTheme(props.colours, (c) => weekDrawing(props, c, WEEK, measure)) }),
  });

const learn = ({ value, cards, progress, outdated, route }: LearnProps): Data => ({
  ...(outdated ? { value: "", cards: "", progress: "" } : { value, cards, progress }),
  sentence: outdated ?? "",
  link: link(route),
  opens: "Lernen öffnen",
});

export function windowsWidgets(
  snapshot: WidgetSnapshot,
  learning: WidgetLearning | undefined,
  colourSet: ColourSet | undefined,
  measure?: Measure,
): WindowsWidgets {
  const timelines = withEnds(widgetTimelines(snapshot, learning, colourSet, SIZES), snapshot.generatedAt);
  const widget = <P>(template: Data, timeline: TimelineEntry<P>[], data: (props: P) => Data) => ({
    template,
    // The first from any time on: a PC's clock can be behind.
    data: { entries: timeline.map(({ date, props }, i) => ({ at: i === 0 ? 0 : minute(date), ...data(props) })) },
  });
  return {
    next: widget(NEXT, timelines.next, next),
    today: widget(TODAY, timelines.today, today),
    week: widget(WEEK_CARD, timelines.week, week(measure)),
    learn: widget(LEARN, timelines.learn, learn),
  };
}
