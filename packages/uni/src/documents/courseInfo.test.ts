import { bundledCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { iliasMemberships, myIliasGroups, saveGroups } from "./courseInfo";
import { rootContainer } from "./layout";
import { createMemoryDocumentStore } from "./store";
import type { CourseRow, GroupRow } from "./types";

const group = (refId: string, title: string, heading = ""): GroupRow => ({ refId, title, description: "", heading });
const course = (refId: string, moduleCode: string): CourseRow => ({
  refId,
  type: "crs",
  title: "Kurs",
  description: "",
  moduleCode,
  position: 0,
  topFolder: "",
  subfolder: "",
  firstSeenAt: 0,
  removedAt: null,
  completeAt: null,
});

async function groupsOf(catalogId: string, rows: readonly GroupRow[]) {
  const store = createMemoryDocumentStore();
  await store.putGroups(rows);
  return (await myIliasGroups(store, bundledCatalog(catalogId))).map((g) => [g.title, g.moduleCode]);
}

describe("myIliasGroups", () => {
  it("names a group's module by the student's catalog in its title, then in its heading, before another code", async () => {
    expect(
      await groupsOf("bsc-chemie-po2025", [
        group("1", "Übungsgruppe OC1 Organische Chemie I"),
        group("2", "Übungsgruppe 3 (Raum C102)", "OC1 Organische Chemie I"),
        group("3", "Tutorium Gruppe 2", "B110 Einführung in die BWL"),
      ]),
    ).toEqual([
      ["Übungsgruppe OC1 Organische Chemie I", "OC1"],
      ["Übungsgruppe 3 (Raum C102)", "OC1"],
      // None of the student's codes: the first distinctive one still names the module.
      ["Tutorium Gruppe 2", "B110"],
    ]);
    expect(
      await groupsOf("ma-peace-research-and-international-relations-po2024", [
        group("4", "M13 Peace Education, Tutorial 1"),
      ]),
    ).toEqual([["M13 Peace Education, Tutorial 1", "PIR-M13"]]);
  });

  it("reads Wirtschaftswissenschaft's groups as before", async () => {
    expect(
      await groupsOf("ecoba-po2023", [
        group("5", "Übung B110 Gruppe 2"),
        group("6", "Tutorium 4", "B180 Jahresabschluss"),
        group("7", "Tutorium 5"),
      ]),
    ).toEqual([
      ["Übung B110 Gruppe 2", "B110"],
      ["Tutorium 4", "B180"],
      ["Tutorium 5", null],
    ]);
  });

  it("keeps the line breaks of a group's description", async () => {
    const store = createMemoryDocumentStore();
    const page = {
      refId: "9",
      type: "grp" as const,
      title: "Gruppe 3",
      moduleCode: null,
      url: "",
      heading: "",
      period: null,
    };
    const lines = "Dienstag 10 - 12 Uhr\nAbgabe montags";
    await saveGroups(store, [{ ...page, description: lines.replace("\n", " "), descriptionLines: lines }]);
    expect((await myIliasGroups(store, bundledCatalog("ecoba-po2023")))[0]?.description).toBe(lines);
  });

  it("keeps the module of the course the crawl found the group in first, for the memberships too", async () => {
    const store = createMemoryDocumentStore();
    await store.putCourse(course("100", "AC1"));
    await store.putContainer({ ...rootContainer("8", "grp", "Übungsgruppe OC1", 0), courseId: "100", parentId: "100" });
    await store.putGroups([group("8", "Übungsgruppe OC1")]);
    const chemie = bundledCatalog("bsc-chemie-po2025");
    expect((await myIliasGroups(store, chemie)).map((g) => g.moduleCode)).toEqual(["AC1"]);
    expect((await iliasMemberships(store, chemie)).map((m) => m.moduleCode)).toEqual(["AC1", "AC1"]);
  });

  it("gives a group the dated sessions the crawl found inside it, not its neighbour's or removed ones", async () => {
    const store = createMemoryDocumentStore();
    const row = (
      id: string,
      parentId: string,
      type: "grp" | "fold" | "sess",
      title: string,
      removedAt = null as number | null,
    ) => store.putContainer({ ...rootContainer(id, "grp", title, 0), courseId: "100", parentId, type, removedAt });
    await store.putCourse(course("100", "B110"));
    await row("8", "100", "grp", "Gruppe 3");
    await row("9", "8", "fold", "Termine");
    await row("10", "9", "sess", "2026-10-20, 10:15 - 11:45: Übung 1");
    await row("11", "8", "sess", "2026-10-27, 10:15 - 11:45: Übung 2", 5);
    // ILIAS's old schedule: only its folder is marked as gone.
    await row("13", "8", "fold", "Termine alt", 5);
    await row("14", "13", "sess", "2026-10-22, 14:15 - 15:45: Übung 1");
    // A broken chain ends.
    await row("15", "16", "fold", "a");
    await row("16", "15", "fold", "b");
    await row("17", "16", "sess", "2026-10-23, 14:15 - 15:45: Übung 1");
    await row("12", "100", "sess", "2026-10-21, 08:15 - 09:45: Vorlesung");
    await row("18", "8", "sess", "2026-10-20, 10:15 - 2026-10-21, 11:45: Workshop");
    await store.putGroups([group("8", "Gruppe 3")]);
    expect((await myIliasGroups(store, bundledCatalog("ecoba-po2023")))[0]?.dates).toEqual([
      { date: "2026-10-20", startMinute: 615, endMinute: 705 },
    ]);
  });

  it("re-resolves stored course titles against the current catalog after a switch of PO or programme", async () => {
    const store = createMemoryDocumentStore();
    await store.putCourse({ ...course("200", "PSYDIAG"), title: "PSYDIAG Basis Diagnostik (WS 2026/27)" });
    await store.putContainer({ ...rootContainer("9", "grp", "Übungsgruppe 1", 0), courseId: "200", parentId: "200" });
    await store.putGroups([group("9", "Übungsgruppe 1")]);
    const psych26 = bundledCatalog("bsc-psychologie-po2026");
    expect((await myIliasGroups(store, psych26)).map((g) => g.moduleCode)).toEqual(["BPSY-PSYDIAG"]);
    expect((await iliasMemberships(store, psych26)).map((m) => m.moduleCode)).toEqual(["BPSY-PSYDIAG", "BPSY-PSYDIAG"]);

    const switched = createMemoryDocumentStore();
    await switched.putCourse({ ...course("300", "C102"), title: "OC1 Organische Chemie (Raum C102) WS 2026/27" });
    const chemie = bundledCatalog("bsc-chemie-po2025");
    expect((await iliasMemberships(switched, chemie)).map((m) => m.moduleCode)).toEqual(["OC1"]);
  });
});
