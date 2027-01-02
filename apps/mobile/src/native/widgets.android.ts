/**
 * Android's side of `widgets.ts`: the same entries (`widgets/androidWidgets.ts`) for the app's own widgets (`modules/home-widgets`),
 * which store them, draw the one that is due and move on by themselves. expo-widgets can't: on Android it keeps no timeline, and a
 * tap on its widgets can't open the app; its SwiftUI layouts stay out of Android's bundle. A binary without the module (runtime a6
 * and older) has no widgets, so nothing is written.
 */
import type { WidgetSnapshot } from "@studium-autopilot/core";
import { requireOptionalNativeModule } from "expo";
import type { WidgetLearning } from "../services/widgetLearning";
import type { ColourSet } from "../ui/tokens";
import { androidWidgets, type PlacedSizes } from "../../widgets/androidWidgets";
import type { WidgetWrite } from "./widgets";

export type { WidgetWrite } from "./widgets";

interface HomeWidgets {
  /** The sizes of the widgets on the home screens. */
  sizes(): PlacedSizes;
  /** Stores the entries and draws the placed widgets anew. */
  write(widgets: string): void;
}

const native = requireOptionalNativeModule<HomeWidgets>("HomeWidgets");

export function widgetsAvailable(): boolean {
  return native !== null;
}

export function writeWidgetSnapshot(
  snapshot: WidgetSnapshot,
  learning?: WidgetLearning,
  colourSet?: ColourSet,
): WidgetWrite {
  if (!native) return "unavailable";
  try {
    native.write(JSON.stringify(androidWidgets(snapshot, learning, colourSet, native.sizes())));
    return "written";
  } catch {
    return "failed";
  }
}
