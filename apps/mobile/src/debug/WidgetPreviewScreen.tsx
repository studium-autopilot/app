/**
 * The widgets drawn inside the app from the timeline it just wrote, with the widget extension's renderer
 * (`modules/widget-preview`): the simulator can't add widgets to the home or lock screen from the command line, so this is how
 * widget screenshots are taken. On web, where there is no extension, each is drawn from its layout's source by stand-ins
 * (`WidgetCanvas.web.tsx`): what it says and where, not how iOS draws it. Demo mode only. `?part=widgets` shows the small and
 * medium ones, `?part=week` the large one, `?part=lock` the lock-screen ones (in dark on a dark backdrop, as the lock screen draws
 * them in one light colour), so each fits a screenshot. Simulator screenshot builds and the web harness only, through
 * `app/debug-widgets.tsx`.
 */
import { berlinToday, widgetSnapshot } from "@studium-autopilot/core";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, type ComponentType } from "react";
import { Dimensions, ScrollView, StyleSheet, Text, useColorScheme, View, type ViewProps } from "react-native";
import { widgetSizes } from "../../widgets/size";
import { widgetTimelines, type WidgetTimelines } from "../../widgets/timeline";
import { writeWidgetSnapshot, type WidgetWrite } from "../native/widgets";
import { learningToday } from "../services/widgetLearning";
import { useSnapshot } from "../state/store";
import { enclosing, lookOf, PALETTES, RADIUS, SYSTEM_RADIUS } from "../ui";
import { WidgetCanvas } from "./WidgetCanvas";

type WidgetName = "NextDateWidget" | "TodayWidget" | "WeekWidget" | "NextClassWidget" | "LearnWidget";
type Family =
  | "systemSmall"
  | "systemMedium"
  | "systemLarge"
  | "accessoryRectangular"
  | "accessoryCircular"
  | "accessoryInline";

interface PreviewProps extends ViewProps {
  name: WidgetName;
  family: Family;
  scheme: "light" | "dark";
  /** Change it after writing a snapshot so the preview reads the timeline again. */
  revision: number;
}

/** The native view draws no container background; the screen puts one behind it. */
const Preview: ComponentType<PreviewProps> | null = requireOptionalNativeModule("WidgetPreview")
  ? requireNativeView<PreviewProps>("WidgetPreview")
  : null;

/** Counts snapshot writes: a new revision makes the preview read the timeline again. */
let writes = 0;

/**
 * iPhone 18 Pro sizes (pt). The home-screen ones, the rectangular lock-screen one and the inline line take the sizes the app sets
 * their texts for on this device instead (`widgetSizes`, `fit.ts`: Apple's table, 234 pt for the line on an iPhone 18 Pro, 225 on an
 * SE), so a text that fits here fits the widget. `part` is the `?part=` that shows the widget.
 */
const WIDGETS: { name: WidgetName; family: Family; width: number; height: number; part: string }[] = [
  { name: "NextDateWidget", family: "systemSmall", width: 170, height: 170, part: "widgets" },
  { name: "LearnWidget", family: "systemSmall", width: 170, height: 170, part: "widgets" },
  { name: "TodayWidget", family: "systemMedium", width: 364, height: 170, part: "widgets" },
  { name: "WeekWidget", family: "systemLarge", width: 364, height: 382, part: "week" },
  { name: "NextClassWidget", family: "accessoryInline", width: 300, height: 22, part: "lock" },
  { name: "NextClassWidget", family: "accessoryRectangular", width: 172, height: 76, part: "lock" },
  { name: "NextDateWidget", family: "accessoryRectangular", width: 172, height: 76, part: "lock" },
  { name: "LearnWidget", family: "accessoryRectangular", width: 172, height: 76, part: "lock" },
  { name: "NextClassWidget", family: "accessoryCircular", width: 76, height: 76, part: "lock" },
  { name: "NextDateWidget", family: "accessoryCircular", width: 76, height: 76, part: "lock" },
  { name: "LearnWidget", family: "accessoryCircular", width: 76, height: 76, part: "lock" },
  { name: "NextDateWidget", family: "accessoryInline", width: 300, height: 22, part: "lock" },
  { name: "LearnWidget", family: "accessoryInline", width: 300, height: 22, part: "lock" },
];

/** Where each widget's timeline is. */
const TIMELINE: Record<WidgetName, keyof WidgetTimelines> = {
  NextDateWidget: "next",
  TodayWidget: "today",
  WeekWidget: "week",
  NextClassWidget: "nextClass",
  LearnWidget: "learn",
};

/** Stands in for a dark lock-screen wallpaper, behind the one-colour widgets. */
const LOCK_BACKDROP = PALETTES.dark.surface2;

export default function WidgetPreviewScreen() {
  const snapshot = useSnapshot();
  const { part } = useLocalSearchParams<{ part?: string }>();
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const { colourSet } = snapshot.settings;
  const colors = PALETTES[lookOf(scheme, colourSet)];
  const ready = snapshot.ready && snapshot.demo;
  const lock = part === "lock";
  const sizes = widgetSizes(Dimensions.get("screen"));
  const sized: Partial<Record<Family, { width: number; height: number }>> = {
    systemSmall: sizes.small,
    systemMedium: sizes.medium,
    systemLarge: sizes.large,
    accessoryRectangular: sizes.lock,
    accessoryInline: { width: sizes.inline, height: 22 },
  };
  const shown = WIDGETS.filter((widget) =>
    part === undefined ? !widget.family.startsWith("accessory") : part === widget.part,
  ).map((widget) => ({
    ...widget,
    ...sized[widget.family],
  }));

  const widgetSnap = useMemo(
    () => (ready ? widgetSnapshot(snapshot.study, snapshot.timetable, snapshot.clock) : null),
    [ready, snapshot.study, snapshot.timetable, snapshot.clock],
  );
  // Today's plan and cards only: the days ahead need the store's runtime, and the preview shows the first entry anyway.
  const learning = useMemo(
    () => (widgetSnap ? learningToday(snapshot, berlinToday(snapshot.clock), widgetSnap.generatedAt) : undefined),
    [widgetSnap, snapshot],
  );

  // The write is synchronous and idempotent, so it goes with the snapshot: the preview views mount after the timeline they read.
  const write = useMemo(
    (): { result: WidgetWrite; revision: number } | null =>
      widgetSnap ? { result: writeWidgetSnapshot(widgetSnap, learning, colourSet), revision: ++writes } : null,
    [widgetSnap, learning, colourSet],
  );
  const written = write?.result ?? "–";

  const first = useMemo(
    () => (widgetSnap ? widgetTimelines(widgetSnap, learning, colourSet, widgetSizes(Dimensions.get("screen"))) : null),
    [widgetSnap, learning, colourSet],
  );
  /** The entry WidgetKit shows now: the last whose date has come. */
  const propsOf = (name: WidgetName): unknown => {
    const entries: readonly { date: Date; props: unknown }[] = first?.[TIMELINE[name]] ?? [];
    return entries.filter((entry) => entry.date.getTime() <= snapshot.clock.now()).at(-1)?.props ?? entries[0]?.props;
  };
  const drawn = Preview && written === "written" ? "native" : WidgetCanvas && first ? "web" : null;
  const backgroundOf = (name: WidgetName, family: Family): string => {
    if (family.startsWith("accessory")) return "transparent";
    const palette = first?.next[0]?.props.colours[scheme];
    const item = first?.next[0]?.props.items[0];
    if (name === "NextDateWidget" && palette && item) return palette.swatches[item.swatch].fill;
    return palette?.card ?? colors.card;
  };

  const meta = { color: colors.muted, fontSize: 13 } as const;

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Stack.Screen options={{ headerShown: true, title: "Widgets", headerBackButtonDisplayMode: "minimal" }} />
      {!snapshot.demo ? <Text style={meta}>Nur im Demo-Modus.</Text> : null}
      {ready ? <Text style={meta}>writeWidgetSnapshot: {written}</Text> : null}
      {ready && drawn ? (
        <View style={[styles.wallpaper, { backgroundColor: lock ? LOCK_BACKDROP : colors.borderStrong }]}>
          {shown.map((widget) => (
            <View
              key={`${widget.name}-${widget.family}`}
              style={[
                styles.widget,
                widget.family === "accessoryCircular" ? styles.round : null,
                {
                  width: widget.width,
                  height: widget.height,
                  backgroundColor: backgroundOf(widget.name, widget.family),
                },
              ]}
            >
              {drawn === "native" && Preview ? (
                <Preview
                  name={widget.name}
                  family={widget.family}
                  scheme={lock ? "dark" : scheme}
                  revision={write?.revision ?? 0}
                  style={StyleSheet.absoluteFill}
                />
              ) : WidgetCanvas ? (
                <WidgetCanvas
                  name={widget.name}
                  family={widget.family}
                  scheme={lock ? "dark" : scheme}
                  props={propsOf(widget.name)}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

/** The wallpaper's room round the widgets; its corner follows theirs (concentric). */
const WALLPAPER_PAD = 12;

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  wallpaper: {
    borderRadius: enclosing(SYSTEM_RADIUS.widget, WALLPAPER_PAD),
    padding: WALLPAPER_PAD,
    gap: 12,
    alignItems: "center",
    flexWrap: "wrap",
    flexDirection: "row",
    justifyContent: "center",
  },
  widget: { borderRadius: SYSTEM_RADIUS.widget, overflow: "hidden" },
  round: { borderRadius: RADIUS.pill },
});
