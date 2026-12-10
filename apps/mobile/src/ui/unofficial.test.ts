import type { Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { guessState, guessWord, officialWords, sessionSlotParts, UNOFFICIAL_MARK, unofficialLabel, unofficialWords, withoutMark } from "./unofficial";

const NBSP = String.fromCharCode(0xa0);
const session = (over: Partial<Session> = {}): Session => ({
  seriesId: "central:x",
  date: "2026-11-23",
  startMinute: 495,
  endMinute: 585,
  room: "Kupferbau, Hörsaal 1",
  online: false,
  status: "normal",
  ...over,
});
const plain = (text: string) => text.replace(/⁠/g, "").replace(new RegExp(NBSP, "g"), " ");

describe("the cohort's unofficial word", () => {
  it("wins over \"geschätzt\" on a date, which such a date also is", () => {
    expect(guessState({ estimated: true, unofficial: true })).toEqual({ label: "inoffiziell", tone: "info", symbol: "info.circle" });
    expect(guessState({ estimated: true })).toEqual({ label: "geschätzt", tone: "warn" });
    expect(guessState({ estimated: false })).toBeNull();
    expect([guessWord({ estimated: true, unofficial: true }), guessWord({ estimated: true }), guessWord({ estimated: false })]).toEqual(["inoffiziell", "geschätzt", null]);
  });

  it("says what the chat says of a session in short words", () => {
    expect(unofficialWords({ startMinute: 510 })).toBe("ab 08:30");
    expect(plain(unofficialWords({ startMinute: 510, endMinute: 600 }))).toBe("08:30–10:00");
    expect(unofficialWords({ endMinute: 600, room: "Hörsaal 21" })).toBe("bis 10:00, Hörsaal 21");
    expect(unofficialWords({ cancelled: true, startMinute: 510 })).toBe("Fällt aus");
    expect(unofficialLabel({ startMinute: 510 })).toBe("inoffiziell: ab 08:30");
    expect(unofficialLabel(undefined)).toBeNull();
  });

  it("keeps the official word for the popup, only what the chat says otherwise", () => {
    expect(plain(officialWords(session({ unofficial: { startMinute: 510 } })))).toBe("Offiziell: 08:15–09:45.");
    expect(plain(officialWords(session({ unofficial: { startMinute: 510, room: "Hörsaal 21" } })))).toBe("Offiziell: 08:15–09:45, Kupferbau, Hörsaal 1.");
    expect(officialWords(session({ unofficial: { room: "Hörsaal 21" }, room: undefined }))).toBe("Offiziell: kein Raum angegeben.");
    expect(officialWords(session({ unofficial: { cancelled: true } }))).toBe("Offiziell findet die Lehrveranstaltung statt.");
  });

  it("writes a row's official time and room; the chat's word stays bound to what it changes (\"looks like whole lesson is inoffiziell\", review 18.11.)", () => {
    expect(plain(sessionSlotParts(session()))).toBe("08:15–09:45 · Kupferbau, Hörsaal 1");
    const late = session({ unofficial: { startMinute: 510, room: "Hörsaal 21" } });
    expect(plain(sessionSlotParts(late))).toBe("08:15–09:45 · Kupferbau, Hörsaal 1");
    expect(unofficialLabel(late.unofficial)).toBe("inoffiziell: ab 08:30, Hörsaal 21");
    expect(plain(sessionSlotParts(session({ unofficial: { cancelled: true } })))).toBe("08:15–09:45 · Kupferbau, Hörsaal 1");
  });

  it("finds the mark at a line's end only", () => {
    expect(withoutMark(`ab 08:30${UNOFFICIAL_MARK}`)).toEqual({ text: "ab 08:30", marked: true });
    expect(withoutMark("ab 08:30")).toEqual({ text: "ab 08:30", marked: false });
  });
});
