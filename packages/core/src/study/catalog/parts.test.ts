/**
 * The part catalogs of degrees made of parts: each names a frame the app knows and a role of it, is registered under the degree
 * its role belongs to, and is refused by the loader where its `part` is wrong.
 */
import { describe, expect, it } from "vitest";
import type { PartRole } from "../rules/types";
import { FRAMES, frameOf } from "./frames/index";
import { parseCatalog } from "./load";
import { bundledCatalog, PROGRAMMES, type Degree } from "./registry";

const DEGREE: Record<PartRole, Degree> = {
  major: "bachelor",
  minor: "minor",
  subject: "teaching",
  education: "teaching",
};

describe("part catalogs", () => {
  const parts = PROGRAMMES.filter((programme) => programme.part !== undefined);

  it("include the Wirtschaftswissenschaft parts", () => {
    expect(parts.map((p) => p.id)).toEqual(
      expect.arrayContaining([
        "bed-wiwi-po2015",
        "med-wirtschaftswissenschaft-po2018",
        "nf-bwl-po2023",
        "nf-vwl-po2023",
      ]),
    );
  });

  for (const programme of parts) {
    it(`${programme.id} names a known frame and one of its roles, under its role's degree`, () => {
      const part = bundledCatalog(programme.id).part;
      const frame = part && frameOf(part.frame);
      expect(frame?.slots.roles.map((slot) => slot.role)).toContain(part?.role);
      expect(programme.degree).toBe(part && DEGREE[part.role]);
      expect(programme.part).toEqual(part);
    });
  }

  it("give every frame's values a source", () => {
    for (const frame of FRAMES) {
      for (const sourced of [frame.slots, frame.grade]) expect(sourced.sources.length, frame.id).toBeGreaterThan(0);
      const graded = Object.values(frame.grade.weights);
      expect(graded.length, frame.id).toBeGreaterThan(0);
      expect(
        frame.thesis.roles.every((role) => frame.slots.roles.some((slot) => slot.role === role)),
        frame.id,
      ).toBe(true);
      const accepted = frame.slots.roles.flatMap((slot) => (slot.accepts === "any" ? [] : (slot.accepts ?? [])));
      expect(
        accepted.filter((id) => id === frame.id || !frameOf(id)),
        frame.id,
      ).toEqual([]);
    }
  });

  it("refuses a part with an unknown frame or role, a role its frame lacks, or ids composition can't prefix", () => {
    const nf = bundledCatalog("nf-bwl-po2023");
    const part = nf.part;
    if (!part) throw new Error("nf-bwl-po2023 is a part");
    expect(parseCatalog({ ...nf, part: { ...part, frame: "krpo1999" } }).kind).toBe("invalid");
    expect(parseCatalog({ ...nf, part: { ...part, role: "elective" } }).kind).toBe("invalid");
    expect(parseCatalog({ ...nf, part: { ...part, sources: [] } }).kind).toBe("invalid");
    expect(parseCatalog({ ...nf, part: { ...part, role: "subject" } })).toEqual({
      kind: "invalid",
      issues: ["part: krpo2021 has no subject"],
    });
    expect(parseCatalog({ ...nf, part: { ...part, excludes: ["bwl"] } })).toEqual({
      kind: "invalid",
      issues: ["part: excludes its own Fachgebiet"],
    });
    const rules = Object.fromEntries(
      Object.entries(nf.rules).map(([track, r]) => [
        track,
        { ...r, blocks: r.blocks.map((b) => (b.id === "electives" ? { ...b, id: "a:b" } : b)) },
      ]),
    );
    expect(parseCatalog({ ...nf, rules }).kind).toBe("invalid");
    const { gaps: _gaps, unchecked: _unchecked, ...withoutNotes } = nf;
    const { sources: _sources, ...partWithoutSources } = part;
    const omitted = parseCatalog({ ...withoutNotes, part: partWithoutSources });
    expect(omitted.kind).toBe("ok");
    if (omitted.kind === "ok") {
      expect(omitted.catalog.gaps).toEqual([]);
      expect(omitted.catalog.unchecked).toEqual([]);
      expect(omitted.catalog.part?.sources).toEqual([]);
    }
  });

  it("reads an Orientierungsprüfung rule's kind, and refuses an unknown one", () => {
    const nf = bundledCatalog("nf-vwl-po2023");
    const withKind = (kind: string) => ({
      ...nf,
      rules: Object.fromEntries(
        Object.entries(nf.rules).map(([track, r]) => [
          track,
          r.orientation ? { ...r, orientation: { ...r.orientation, kind } } : r,
        ]),
      ),
    });
    const read = parseCatalog(withKind("moduleDeadline"));
    expect(
      read.kind === "ok" && Object.values(read.catalog.rules).some((r) => r.orientation?.kind === "moduleDeadline"),
    ).toBe(true);
    expect(parseCatalog(withKind("orientation")).kind).toBe("invalid");
  });
});
