import type { GridItem } from "@studium-autopilot/core";
import { roomChanged, type UsualSlot } from "./exceptionLines";
import type { Theme } from "../tokens/theme";

/**
 * The colour of a week box's room line (`GridBox`): the change's where the session is in another room than the series' usual one
 * (E210, moved to 16:00 and into Brechtbau, Raum 037, read "Brechtbau, Raum 037" in grey, as its usual room); else `roomColour`
 * for a session as planned and muted for a changed or cancelled one, so a time-only move keeps its room grey.
 */
export function roomLineColour(item: GridItem, usual: UsualSlot, theme: Theme): string {
  if (roomChanged(item, usual)) return changeColour(theme);
  const quietCancel = item.cancelReason === "break" || item.cancelReason === "dayOff";
  return item.exception || quietCancel || item.placeholder
    ? theme.colors.muted
    : theme.roomColour(item.kind === "lecture");
}

/** What changed, in amber on a changed session's fill. */
export function changeColour(theme: Theme): string {
  return theme.ink(theme.colors.warn, theme.tint(theme.colors.warn, "exception"));
}
