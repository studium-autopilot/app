import { bundledCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { elsewhereText, planElsewhere } from "./planElsewhere";

describe("planElsewhere", () => {
  it("says in the week and on a day that Infection Biology's courses in Lambaréné aren't in the app", () => {
    const elsewhere = planElsewhere(bundledCatalog("msc-infection-biology-and-control-po2023"));
    for (const place of ["week", "day"] as const) {
      expect(elsewhereText(elsewhere, place)).toContain("in Lambaréné");
      expect(elsewhereText(elsewhere, place)).toContain("Ein Tag ohne Eintrag ist deshalb nicht frei.");
    }
  });

  it("says nothing for a programme taught in Tübingen", () => {
    const elsewhere = planElsewhere(bundledCatalog("msc-population-based-medicine-po2023"));
    expect(elsewhere).toEqual({});
    expect(elsewhereText(elsewhere, "week")).toBeNull();
  });
});
