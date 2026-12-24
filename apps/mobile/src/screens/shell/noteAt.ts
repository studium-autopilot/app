import type { ViewStyle } from "react-native";
import { RADIUS, sheetFloat, SPACE } from "../../ui/tokens";
import type { NavForm } from "./navForm";

/** At most this wide on an iPad: a line of status, not a bar across the screen. */
const NOTE_MAX = 340;

/** Where the note stands: over the pages, in the wide sidebar's foot, or over a Windows sheet. */
export type NotePlace =
  | { kind: "pages"; form: Exclude<NavForm, "wide">; clear: number; safeBottom: number }
  | { kind: "foot" }
  | { kind: "sheet" };

/** Over the bar its last row's room (16 pt) holds part of the note, which stands 8 pt off the bar. */
const OFF_BAR = SPACE.l - SPACE.s;

export function noteAt(place: NotePlace, room: { edge: number; width: number; bottom: number }): ViewStyle {
  const { edge, width, bottom } = room;
  if (place.kind === "foot") return { marginHorizontal: SPACE.xs, marginBottom: SPACE.s, borderRadius: RADIUS.card };
  const float = {
    position: "absolute",
    width: Math.min(NOTE_MAX, width - 2 * edge),
    borderRadius: RADIUS.pill,
  } as const;
  if (place.kind === "sheet") return { ...float, right: edge, bottom: sheetFloat(bottom, edge).bottom };
  if (place.form === "bar") return { ...float, right: edge, bottom: place.clear - OFF_BAR };
  return { ...float, left: edge, bottom: Math.max(edge, place.safeBottom) };
}
