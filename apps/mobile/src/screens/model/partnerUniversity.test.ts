/**
 * What the app says where another university teaches part of the degree (invented weeks): Stuttgart's courses and files of the B.Sc.
 * Medizintechnik, and the B.Sc. Pflege, of which nobody publishes what Esslingen keeps. An empty day is never called free.
 */
import { bundledCatalog, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { widgetColours } from "../../../widgets/colours";
import { classProps } from "../../../widgets/nextClass";
import { todayProps } from "../../../widgets/today";
import { weekProps } from "../../../widgets/week";
import { quietWeekText } from "../shared/quietWeekText";
import { elsewhereText, partnerLoginText, partnerModuleText, planElsewhere } from "./planElsewhere";

const medtech = planElsewhere(bundledCatalog("bsc-medizintechnik-po2025"));
const nursing = planElsewhere(bundledCatalog("bsc-pflege-po2025"));

describe("a degree two universities run together", () => {
  it("names the other one's portals, and leaves the rest of the plan to Alma and ILIAS", () => {
    for (const id of ["bsc-medizintechnik-po2025", "bsc-medizintechnik-po2024", "bsc-medizintechnik-po2020"]) {
      const { timetable, exams, partner } = planElsewhere(bundledCatalog(id));
      expect([timetable, exams], id).toEqual([undefined, undefined]);
      expect([partner?.timetable.name, partner?.documents.name], id).toEqual(["C@MPUS", "ILIAS Stuttgart"]);
    }
    expect(nursing.partner).toMatchObject({ name: "Hochschule Esslingen", unsure: true });
    for (const id of ["stex-humanmedizin-po2016", "bsc-informatik-po2021", "evtheol-diplom-po2019"])
      expect(planElsewhere(bundledCatalog(id)).partner, id).toBeUndefined();
  });

  it("says under each week and day that an empty one isn't a free one", () => {
    for (const place of ["week", "day"] as const) {
      expect(elsewhereText(medtech, place)).toBe(
        "Kurse an der Universität Stuttgart stehen in C@MPUS, nicht in dieser App. Ein Tag ohne Eintrag ist deshalb nicht unbedingt frei.",
      );
      expect(elsewhereText(nursing, place)).toBe(
        "Kurse an der Hochschule Esslingen und Praxiseinsätze stehen vielleicht nicht in Alma und fehlen dann hier. Ein Tag ohne Eintrag ist deshalb nicht unbedingt frei.",
      );
    }
    // Every exam is in Alma, Stuttgart's too: nothing to warn of among the exams.
    expect([elsewhereText(medtech, "exams"), elsewhereText(nursing, "exams")]).toEqual([null, null]);
  });

  it("says where the other university's files are, and only that they may be missing where nobody knows", () => {
    expect(elsewhereText(medtech, "documents")).toContain("liegen in ILIAS Stuttgart, und das liest diese App nicht");
    expect(elsewhereText(nursing, "documents")).toContain("liegen vielleicht nicht im ILIAS der Uni Tübingen");
    expect(elsewhereText(planElsewhere(bundledCatalog("bsc-informatik-po2021")), "documents")).toBeNull();
    expect(partnerModuleText(medtech.partner!)).toContain("Zur Prüfung meldest du dich in Alma an");
    expect(partnerLoginText(medtech.partner!)).toBe(
      "Kurse und Unterlagen der Universität Stuttgart kommen damit nicht.",
    );
    expect(partnerLoginText(nursing.partner!)).toContain("Was nur in Systemen der Hochschule Esslingen steht");
  });

  it("calls a teaching week without sessions empty only as far as Alma knows", () => {
    const quiet = {
      examPeriod: null,
      lecturesFrom: { date: "2027-04-12", estimated: false },
      nextTeachingWeek: null,
    } as unknown as Parameters<typeof quietWeekText>[1];
    const title = (shared?: boolean) => quietWeekText({ kind: "noSessions" }, quiet, "2026-11-09", shared).title;
    expect([title(true), title()]).toEqual(["Keine Lehrveranstaltungen laut Alma", "Keine Lehrveranstaltungen"]);
  });
});

describe("the widgets of such a degree", () => {
  const TODAY = "2026-11-09";
  const colours = widgetColours();
  const lecture: WidgetSession = {
    date: "2026-11-10",
    startMinute: 615,
    endMinute: 705,
    moduleCode: "MT24_1.1",
    moduleName: "Experimentalphysik 1",
    kind: "lecture",
    room: "HS 9",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
  };
  const snapshot = (sessions: WidgetSession[], onlyAlma = true): WidgetSnapshot => ({
    generatedAt: 0,
    today: TODAY,
    ...(onlyAlma ? { onlyAlma } : {}),
    weeks: [{ monday: TODAY, isoWeek: 46, empty: sessions.length ? null : { kind: "noSessions" }, sessions }],
    due: [],
  });
  const at = (date: string) => ({ date, minute: 480 });

  it("head every day and week with where it is from", () => {
    expect(todayProps(snapshot([lecture]), at(TODAY), colours).heading).toBe("Morgen laut Alma");
    expect(todayProps(snapshot([lecture]), at("2026-11-10"), colours).heading).toBe("Heute laut Alma");
    expect(weekProps(snapshot([lecture]), at(TODAY), colours).heading).toBe("Woche laut Alma");
    expect(todayProps(snapshot([lecture], false), at(TODAY), colours).heading).toBe("Morgen");
    expect(weekProps(snapshot([lecture], false), at(TODAY), colours).heading).toBe("Woche");
  });

  it("never call an empty week one without classes", () => {
    const said = "Keine Lehrveranstaltungen laut Alma";
    expect(todayProps(snapshot([]), at(TODAY), colours).empty).toBe(said);
    expect(weekProps(snapshot([]), at(TODAY), colours).empty).toBe(said);
    expect(classProps(snapshot([]), at(TODAY)).empty).toBe(said);
  });

  it("say on the lock screen that the next class is only Alma's, unless it is today's", () => {
    expect(classProps(snapshot([lecture]), at(TODAY)).items[0]?.room).toBe("HS 9 · laut Alma");
    expect(classProps(snapshot([lecture]), at("2026-11-10")).items[0]?.room).toBe("HS 9");
    expect(classProps(snapshot([lecture], false), at(TODAY)).items[0]?.room).toBe("HS 9");
  });
});
