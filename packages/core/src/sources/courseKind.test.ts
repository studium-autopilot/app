import { describe, expect, it } from "vitest";
import { courseKindOf } from "./courseKind";

describe("courseKindOf", () => {
  it.each([
    ["B110 Einführung in die BWL Vorlesung", "lecture"],
    ["Übung zur Vorlesung Statistik", "exercise"],
    ["Vorlesung mit Übung", "lecture"],
    ["Tutorium zur Vorlesung", "tutorial"],
    ["Tutorial on Global Strategy", "tutorial"],
    ["E324 Kolloquium", "seminar"],
    ["Lecture: Microeconomics", "lecture"],
    ["Data Science Lab", "other"],
  ] as const)("%s → %s", (title, kind) => {
    expect(courseKindOf(title)).toBe(kind);
  });
});
