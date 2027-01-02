import {
  berlinToUtc,
  bundledCatalog,
  examFrom,
  examOverview,
  moduleProcedureOf,
  type Exam,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { planNotifications } from "../../services/notificationPlan";
import { notificationText } from "../../services/notificationText";
import { DAY, exam, study } from "../../services/testing/almaStudy";
import { decisionDeadlines } from "./decisionDeadlines";
import { withdrawDay, withdrawText } from "./withdrawal";

/** "Klausur oder mündliche Prüfung" in the catalog: six working days to withdraw if it is oral, one if it is written. */
const code = "MEINFM3210";
const catalog = bundledCatalog("bsc-medieninformatik-po2021");
const data = study({
  enrollments: null,
  catalog,
  own: [exam("own", DAY, { moduleCode: code, title: "Prüfung" })],
  modules: [{ code, status: "registered" }],
});
const withdrawBy = (one: Exam, today: string) =>
  withdrawDay(moduleProcedureOf(catalog, one.moduleCode), catalog, one, true, today);

describe("an exam that may be written or oral", () => {
  it("says the earlier last day and why, then the written exam's, and nothing once that is over", () => {
    const row = (today: string) => {
      const by = withdrawBy(examFrom(data.events[0]!, data, today), today);
      return by && withdrawText(by, today);
    };
    expect(row("2027-01-18")).toBe("abmelden bis Di 02.02., falls mündlich, sonst bis Di 09.02.");
    expect(row("2027-02-02")).toBe("abmelden bis heute, falls mündlich, sonst bis Di 09.02.");
    expect(row("2027-02-03")).toBe("abmelden bis Di 09.02., falls schriftlich");
    expect(row("2027-02-09")).toBe("abmelden bis heute, falls schriftlich");
    expect(row("2027-02-10")).toBeNull();
  });

  it("stands among the Fristen on the same days", () => {
    const fristen = (today: string) =>
      decisionDeadlines({
        overview: examOverview(data, today),
        procedureOf: () => null,
        today,
        registered: () => true,
        withdrawBy: (one) => withdrawBy(one, today),
      }).map((deadline) => deadline.date);
    expect(fristen("2027-01-18")).toEqual(["2027-02-02"]);
    expect(fristen("2027-02-03")).toEqual(["2027-02-09"]);
  });

  it("rings once, the evening before the earlier day, with both", () => {
    const plan = planNotifications(data, "2027-01-18", berlinToUtc("2027-01-18", 600));
    const week = plan.filter((one) => one.kind === "exam-week");
    expect(week.map((one) => one.at)).toEqual([berlinToUtc("2027-02-01", 18 * 60)]);
    expect(notificationText(week[0]!).body).toMatch(/abmelden bis morgen, falls mündlich, sonst bis Di 09\.02\.$/);
  });
});
