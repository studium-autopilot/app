import { describe, expect, it } from "vitest";
import { itemFacts } from "./itemFacts";

describe("itemFacts", () => {
  it("reads a forum's unread posts, a group's last day to join and its free places as ILIAS writes them", () => {
    expect(itemFacts(["Beiträge (Ungelesen): 4 (1)", "Letzter Beitrag: Frage zu Blatt 3 von …"], "2026-11-09")).toEqual({ unread: 1, joinUntil: null, freePlaces: null });
    expect(itemFacts(["Anmeldungsende: 30. Apr 2027, 00:00", "Freie Plätze: 37"], "2026-11-09")).toEqual({ unread: null, joinUntil: "2027-04-30", freePlaces: 37 });
    expect(itemFacts(["Anmeldungsende: Morgen, 12:00"], "2026-11-09").joinUntil).toBe("2026-11-10");
  });

  it("reads nothing from other properties", () => {
    expect(itemFacts(["Beitrittszeitraum: Keine Anmeldung möglich", "Typ: LTI-Konsument", "Keine freien Plätze"], "2026-11-09")).toEqual({
      unread: null, joinUntil: null, freePlaces: null,
    });
  });
});
