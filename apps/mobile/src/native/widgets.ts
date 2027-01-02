/**
 * Home-screen and lock-screen widgets (`expo-widgets`, layouts in `apps/mobile/widgets/`). The data layer calls
 * `writeWidgetSnapshot` after every refresh with core's `widgetSnapshot(...)` and the learning days ahead (`widgetLearning`);
 * this turns them into the coming week's timeline entries per widget and a last one that asks for the app, stores them in the App
 * Group container
 * (`group.io.github.pdotwalt.studiumautopilot`, shared with the widget extension) and reloads the widgets.
 *
 * Without the App Group (a build without the widget extension) nothing is written. A binary whose extension
 * lacks a widget (runtime 2 has no "Nächste Veranstaltung" and "Lernen") keeps its timeline unread.
 */
import type { WidgetSnapshot } from "@studium-autopilot/core";
import { requireOptionalNativeModule } from "expo";
import { Dimensions } from "react-native";
import type { WidgetLearning } from "../services/widgetLearning";
import type { ColourSet } from "../ui/tokens";
import LearnWidget from "../../widgets/LearnWidget";
import NextClassWidget from "../../widgets/NextClassWidget";
import NextDateWidget from "../../widgets/NextDateWidget";
import TodayWidget from "../../widgets/TodayWidget";
import WeekWidget from "../../widgets/WeekWidget";
import { widgetSizes } from "../../widgets/size";
import { widgetTimelines, withEnds } from "../../widgets/timeline";

export type WidgetWrite = "written" | "unavailable" | "failed";

/** `widgetsDirectory` is the App Group folder, empty when the app has no App Group entitlement. */
const native = requireOptionalNativeModule<{ widgetsDirectory?: string | null }>("ExpoWidgets");

export function widgetsAvailable(): boolean {
  return Boolean(native?.widgetsDirectory);
}

export function writeWidgetSnapshot(
  snapshot: WidgetSnapshot,
  learning?: WidgetLearning,
  colourSet?: ColourSet,
): WidgetWrite {
  if (!widgetsAvailable()) return "unavailable";
  try {
    // The texts are set for the widgets of this device's screen: the week's boxes, the titles and rows.
    const sizes = widgetSizes(Dimensions.get("screen"));
    const timelines = withEnds(widgetTimelines(snapshot, learning, colourSet, sizes), snapshot.generatedAt);
    NextDateWidget.updateTimeline(timelines.next);
    TodayWidget.updateTimeline(timelines.today);
    WeekWidget.updateTimeline(timelines.week);
    NextClassWidget.updateTimeline(timelines.nextClass);
    LearnWidget.updateTimeline(timelines.learn);
    return "written";
  } catch {
    return "failed";
  }
}
