import type { DegreeMatch } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ AppState: {} }));
vi.mock("../../../../state/store", () => ({ useActions: vi.fn() }));

import { enrolledOf } from "./reading";

const exact = (name: string, semester: number | null = 3): DegreeMatch => ({
  ...{ subjects: [{ name, match: { kind: "exact", programme: `bsc-${name}` } }], semester },
  prefill: { programme: `bsc-${name}` },
});
const unknown: DegreeMatch = {
  ...{ subjects: [{ name: "Beispielkunde", match: { kind: "none" } }], semester: 2 },
  prefill: null,
};

describe("what Alma says", () => {
  it("is certain where the app knows every degree", () => {
    expect(enrolledOf([exact("biologie")])).toMatchObject({
      certain: true,
      enrolled: [{ name: "biologie", semester: 3 }],
    });
    expect(enrolledOf([exact("biologie"), exact("chemie", 1)])).toMatchObject({ certain: true });
  });

  it("is never certain where one of them isn't known, or none was read", () => {
    expect(enrolledOf([unknown])).toMatchObject({ certain: false, enrolled: [] });
    expect(enrolledOf([exact("biologie"), unknown])).toMatchObject({ certain: false });
    expect(enrolledOf([])).toMatchObject({ certain: false });
  });

  it("names both subjects of a degree with two", () => {
    const both: DegreeMatch = {
      ...{ semester: 5, prefill: { programme: "ba-hf", parts: ["ba-nf"] } },
      subjects: ["Geschichte", "Philosophie"].map((name) => ({ name, match: { kind: "exact", programme: name } })),
    };
    expect(enrolledOf([both])).toMatchObject({ enrolled: [{ name: "Geschichte und Philosophie", parts: ["ba-nf"] }] });
  });
});
