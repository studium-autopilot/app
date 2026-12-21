import { describe, expect, it } from "vitest";
import { itemFacts } from "./itemFacts";

describe("itemFacts", () => {
  const listedOn = "2026-11-30";

  it("reads a submission deadline's day, ILIAS's Heute and Morgen against the listing's day", () => {
    expect(itemFacts(["Abgabetermin: 2. Dez 2026, 12:00"], listedOn).dueOn).toBe("2026-12-02");
    expect(itemFacts(["Abgabetermin: Heute, 12:00"], listedOn).dueOn).toBe("2026-11-30");
    expect(itemFacts(["Abgabetermin: Morgen, 23:59"], listedOn).dueOn).toBe("2026-12-01");
    expect(itemFacts(["Abgabetermin: Gestern, 12:00"], listedOn).dueOn).toBe("2026-11-29");
  });

  it("keeps a stored Heute on the listing's day, so it is past once the listing is old", () => {
    expect(itemFacts(["Abgabetermin: Heute, 12:00"], "2026-11-28").dueOn).toBe("2026-11-28");
  });

  it("has no deadline for other properties", () => {
    expect(itemFacts(["Verfügbarkeit: Heute, 12:00", "Freie Plätze: 5"], listedOn)).toEqual({
      unread: null,
      joinUntil: null,
      freePlaces: 5,
      dueOn: null,
    });
  });
});
