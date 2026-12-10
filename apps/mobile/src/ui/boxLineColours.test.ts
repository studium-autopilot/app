import type { GridItem } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { changeColour, roomLineColour } from "./boxLineColours";
import { LOOKS, themeFor } from "./theme";

// The edge case's E210, Tuesday 14:00 in Kupferbau, Hörsaal 24 as a rule.
const usual = { startMinute: 840, room: "Kupferbau, Hörsaal 24" };
const planned = { kind: "lecture", status: "planned", exception: false, cancelReason: null, placeholder: false, startMinute: 840, room: usual.room } as unknown as GridItem;
const changed = { ...planned, status: "changed", exception: true } as GridItem;

describe("a week box's room line colour", () => {
  for (const look of LOOKS) {
    const theme = themeFor(look);
    const amber = changeColour(theme);

    it(`draws the new room after a moved time in the change's colour, not grey (E210 into Brechtbau, Raum 037; ${look})`, () => {
      expect(roomLineColour({ ...changed, startMinute: 960, room: "Brechtbau, Raum 037" }, usual, theme)).toBe(amber);
    });

    it(`keeps the usual room's grey where only the time moved (${look})`, () => {
      expect(roomLineColour({ ...changed, startMinute: 960 }, usual, theme)).toBe(theme.colors.muted);
      expect(amber).not.toBe(theme.colors.muted);
    });

    it(`draws a room-only change's room in the change's colour, as before (${look})`, () => {
      expect(roomLineColour({ ...changed, room: "Brechtbau, Raum 037" }, usual, theme)).toBe(amber);
    });

    it(`keeps a planned session's room colour and a cancelled one's grey (${look})`, () => {
      expect(roomLineColour(planned, usual, theme)).toBe(theme.roomColour(true));
      expect(roomLineColour({ ...planned, kind: "exercise" } as GridItem, usual, theme)).toBe(theme.roomColour(false));
      const cancelled = { ...changed, cancelReason: "cancelled", startMinute: 960, room: "Brechtbau, Raum 037" } as GridItem;
      expect(roomLineColour(cancelled, usual, theme)).toBe(theme.colors.muted);
    });
  }
});
