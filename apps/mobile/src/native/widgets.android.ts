/**
 * Android's side of `widgets.ts`: Android has no widgets, because expo-widgets there can neither open the app when a widget is
 * tapped nor keep a timeline. So nothing is written, as in a build without the widget extension, and the iOS layouts in
 * `apps/mobile/widgets/` (SwiftUI's) stay out of Android's bundle.
 */
import type { WidgetSnapshot } from "@studium-autopilot/core";
import type { WidgetLearning } from "../services/widgetLearning";
import type { ColourSet } from "../ui/tokens";
import type { WidgetWrite } from "./widgets";

export type { WidgetWrite } from "./widgets";

export function widgetsAvailable(): boolean {
  return false;
}

export function writeWidgetSnapshot(
  _snapshot: WidgetSnapshot,
  _learning?: WidgetLearning,
  _colourSet?: ColourSet,
): WidgetWrite {
  return "unavailable";
}
