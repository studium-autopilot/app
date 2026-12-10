import type { GridItem } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { sessionStyle, styleLegend } from "./weekLegend";

const item = (kind: GridItem["kind"], extra: Partial<GridItem> = {}): GridItem =>
  ({ kind, colour: 1, online: false, placeholder: false, exception: false, cancelReason: null, ...extra }) as GridItem;

describe("styleLegend", () => {
  it("names the styles an iPhone's week shows, and only those (nothing told a lecture from an exercise, Philip 11.11.)", () => {
    expect(styleLegend([item("lecture", { colour: 3 }), item("exercise", { colour: 2 }), item("lecture", { colour: 5 })])).toEqual([
      { style: "filled", label: "Vorlesung" },
      { style: "outlined", label: "Übung" },
    ]);
    expect(styleLegend([item("tutorial")])).toEqual([{ style: "outlined", label: "Tutorium" }]);
    expect(styleLegend([])).toEqual([]);
  });

  it("carries no module's colour: its samples are grey, a green one read as S100 (review 17.11.)", () => {
    for (const entry of styleLegend([item("lecture", { colour: 3 }), item("exercise", { colour: 2, online: true }), item("exercise", { placeholder: true })])) {
      expect(Object.keys(entry).sort()).toEqual(["label", "style"]);
    }
  });

  it("names Übung and Tutorium each where the week shows them, never one for the other (Philip, 18.11.)", () => {
    expect(styleLegend([item("tutorial"), item("exercise")])[0]?.label).toBe("Übung, Tutorium");
    expect(styleLegend([item("seminar"), item("tutorial"), item("exercise")])[0]?.label).toBe("Übung, Tutorium u. a.");
    expect(styleLegend([item("seminar"), item("tutorial")])[0]?.label).toBe("Tutorium u. a.");
  });

  it("puts every other outlined kind behind \"u. a.\", whatever their count (\"Übung, Seminar\" became \"Übung u. a.\" once a group was chosen, review 17.11.)", () => {
    expect(styleLegend([item("seminar"), item("exercise")])[0]?.label).toBe("Übung u. a.");
    expect(styleLegend([item("seminar"), item("other"), item("exercise")])[0]?.label).toBe("Übung u. a.");
    expect(styleLegend([item("seminar")])[0]?.label).toBe("Seminar");
    expect(styleLegend([item("seminar"), item("other")])[0]?.label).toBe("Seminar u. a.");
  });

  it("draws a session's box as the week does: a lecture filled, any other kind outlined, online dashed", () => {
    expect(["lecture", "exercise", "tutorial", "other"].map((kind) => sessionStyle(kind as GridItem["kind"], false))).toEqual(["filled", "outlined", "outlined", "outlined"]);
    expect(sessionStyle("tutorial", true)).toBe("online");
  });

  it("adds online and a later start, and leaves out boxes that say what they are", () => {
    expect(styleLegend([item("lecture", { online: true }), item("exercise", { placeholder: true, startsOn: "2026-11-18" })])).toEqual([
      { style: "filled", label: "Vorlesung" },
      { style: "online", label: "online" },
      { style: "later", label: "beginnt später" },
    ]);
    expect(styleLegend([item("exercise", { exception: true }), item("lecture", { cancelReason: "break" })])).toEqual([]);
  });
});
