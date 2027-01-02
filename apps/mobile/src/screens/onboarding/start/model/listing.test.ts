import { headedDegree, programmeFamilies } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../settings/ProgrammePicker", async () => {
  const core = await import("@studium-autopilot/core");
  return {
    programmePickerMatches: (query: string) => core.searchProgrammes(query, 8, core.UNIVERSITY_PROGRAMMES),
  };
});

import { degreeTabs, missingListing, partListing, programmeListing } from "./listing";

const last = <T>(of: readonly T[]) => of[of.length - 1];

describe("the lists of the first start", () => {
  it("has every programme of the app under its degree, and the missing one at the end of each", () => {
    const seen = new Set<string>();
    degreeTabs().forEach((_, tab) => {
      const { items, picks } = programmeListing({ tab, query: "" });
      expect(last(items)).toMatchObject({ kind: "missing", name: "Mein Studiengang fehlt" });
      for (const one of picks.values()) if (one.kind === "programme") seen.add(one.family.family);
      for (const item of items) if (item.kind !== "label") expect(picks.has(item.key)).toBe(true);
    });
    expect([...seen].sort()).toEqual(
      programmeFamilies()
        .map((family) => family.family)
        .sort(),
    );
  });

  it("gives every row a key of its own, and the whole name to what was picked", () => {
    for (let tab = 0; tab < degreeTabs().length; tab++) {
      const { items } = programmeListing({ tab, query: "" });
      expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
    }
    const { picks } = programmeListing({ tab: 0, query: "economics" });
    expect([...picks.values()].some((one) => one.kind === "programme" && one.title.startsWith("B.Sc. "))).toBe(true);
  });

  it("says that nothing was found, and still offers the missing one", () => {
    const { items, note } = programmeListing({ tab: 0, query: "qqqq" });
    expect(items).toHaveLength(1);
    expect(note).toContain("qqqq");
  });

  it("asks for the other subject of a degree made of two, never for the one chosen", () => {
    const heads = programmeFamilies().flatMap((family) => {
      const id = family.pos[0]?.id;
      const degree = id === undefined ? null : headedDegree({ programme: id });
      return degree ? [{ family, degree }] : [];
    });
    expect(heads.length).toBeGreaterThan(0);
    for (const { family, degree } of heads) {
      const { picks } = partListing({ degree, query: "" });
      expect(picks.get("missing")).toEqual({ kind: "part", family: null, title: null });
      for (const one of picks.values()) if (one.kind === "part") expect(one.family?.family).not.toBe(family.family);
    }
  });

  it("finds the missing programme among all of the university's, and leads to the app's own where it has it", () => {
    expect(missingListing({ query: "", sends: true }).items).toEqual([]);
    const { picks } = missingListing({ query: "economics", sends: true });
    expect([...picks.values()].some((one) => one.kind === "programme")).toBe(true);
    const kinds = new Set([...missingListing({ query: "a", sends: true }).picks.values()].map((one) => one.kind));
    expect([...kinds].every((kind) => kind === "programme" || kind === "named")).toBe(true);
  });
});
