import { bundledCatalog, type CourseSeries } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { sessionHead } from "./sessionHead";

const catalog = bundledCatalog();
const series = (extra: Partial<CourseSeries>): CourseSeries => ({
  id: "central:x",
  source: "central",
  moduleCode: "S110",
  kind: "exercise",
  title: "Übung zu Explorative Datenanalyse",
  semester: "WS 2026/27",
  ...extra,
});

describe("the session sheet's head", () => {
  it("titles the module once and says the kind under it; Alma's title that only repeats both stays out (review 18.11.)", () => {
    expect(sessionHead(catalog, series({ group: "5" }))).toEqual({ title: "S110 Datenanalyse", kind: "Übung", facts: ["Gruppe 5"], courseTitle: null });
    expect(sessionHead(catalog, series({ kind: "tutorial", title: "B180 Tutorium zum Jahresabschluss", moduleCode: "B180" }))).toMatchObject({
      title: "B180 Jahresabschluss",
      kind: "Tutorium",
      courseTitle: null,
    });
    expect(sessionHead(catalog, series({ kind: "lecture", title: "Explorative Datenanalyse" }), { bookmarked: true })).toEqual({
      title: "S110 Datenanalyse",
      kind: "Vorlesung",
      facts: ["in Alma nur vorgemerkt"],
      courseTitle: null,
    });
    expect(sessionHead(catalog, series({ moduleCode: "B290", title: "Tutorial on Global Strategy" })).courseTitle).toBeNull();
  });

  it("says Tutorium for S110's group and leaves out Alma's \"Übung zu …\", which names another kind (review 18.11.: \"Tutorium\" over \"Übung zu Explorative Datenanalyse\")", () => {
    expect(sessionHead(catalog, series({ kind: "tutorial", group: "5" }))).toEqual({ title: "S110 Datenanalyse", kind: "Tutorium", facts: ["Gruppe 5"], courseTitle: null });
    const more = "Übung zu Explorative Datenanalyse: Gruppenarbeit";
    expect(sessionHead(catalog, series({ kind: "tutorial", title: more })).courseTitle).toBeNull();
    expect(sessionHead(catalog, series({ kind: "exercise", title: more })).courseTitle).toBe(more);
  });

  it("keeps Alma's title where it says more, and a course of no kind by its own name", () => {
    expect(sessionHead(catalog, series({ kind: "seminar", moduleCode: "B290", title: "Seminar zu Global Strategy: Fallstudien" })).courseTitle).toBe(
      "Seminar zu Global Strategy: Fallstudien",
    );
    expect(sessionHead(catalog, series({ kind: "other", title: "Data Science Lab" }))).toEqual({
      title: "S110 Datenanalyse",
      kind: "Data Science Lab",
      facts: [],
      courseTitle: null,
    });
  });

  it("says with the group how it became the student's, the one place that explains something (the footer said \"Alma-Stundenplan\": \"Unnecessary\", review 18.11.)", () => {
    expect(sessionHead(catalog, series({ group: "5" }), { via: "ilias" }).facts).toEqual(["Gruppe 5 laut ILIAS"]);
    expect(sessionHead(catalog, series({ group: "Gruppe 6" }), { via: "alma" }).facts).toEqual(["Gruppe 6 laut Alma"]);
    expect(sessionHead(catalog, series({ group: "2" }), { via: "choice" }).facts).toEqual(["Gruppe 2, selbst gewählt"]);
    expect(sessionHead(catalog, series({}), { via: "ilias" }).facts).toEqual(["deine Gruppe laut ILIAS"]);
  });

  it("titles a course of no module by its own title", () => {
    const { moduleCode: _none, ...ring } = series({ kind: "lecture", title: "Ringvorlesung Nachhaltigkeit", source: "alma" });
    expect(sessionHead(catalog, ring)).toEqual({ title: "Ringvorlesung Nachhaltigkeit", kind: "Vorlesung", facts: [], courseTitle: null });
  });

  it("marks English-taught courses on the kind line and stays quiet for German", () => {
    expect(sessionHead(catalog, series({ kind: "lecture", language: "englisch" })).kind).toBe("Vorlesung (englisch)");
    expect(sessionHead(catalog, series({ kind: "lecture", language: "deutsch" })).kind).toBe("Vorlesung");
    expect(sessionHead(catalog, series({ kind: "other", title: "Data Science Lab", language: "englisch" })).kind).toBe("Data Science Lab (englisch)");
  });
});
