import { describe, expect, it } from "vitest";
import { missingReport, readSummary, totals } from "./downloads-report.mjs";

const HEAD = "Provider\tTitle\tProduct Type Identifier\tUnits\tCountry Code\tApple Identifier";
const report = (...rows) => [HEAD, ...rows.map((r) => r.join("\t"))].join("\n");

describe("readSummary", () => {
  it("counts first downloads, redownloads and updates of every device kind for the app only", () => {
    const tsv = report(
      ["APPLE", "App", "1F", "2", "DE", "111"],
      ["APPLE", "App", "1T", "1", "AT", "111"],
      ["APPLE", "App", "1", "1", "DE", "111"],
      ["APPLE", "App", "3F", "3", "DE", "111"],
      ["APPLE", "App", "7", "4", "DE", "111"],
      ["APPLE", "Other", "1F", "9", "DE", "222"],
      ["APPLE", "App", "IA1", "5", "DE", "111"],
    );
    expect(readSummary(tsv, "111")).toEqual({ new: 4, redownload: 3, update: 4 });
  });

  it("refuses a report whose columns it doesn't know instead of counting nothing", () => {
    expect(() => readSummary("Provider\tUnits\nAPPLE\t1", "111")).toThrow(/Product Type Identifier/);
  });
});

describe("missingReport", () => {
  it("tells a day without downloads from a report not out yet, and knows no other answer", () => {
    expect(missingReport("There were no sales for the date specified.")).toBe("none");
    expect(missingReport("Report is not available yet. Daily reports for the Americas are available by 5 am Pacific Time")).toBe("pending");
    expect(missingReport("The API key in use does not allow this request")).toBeNull();
  });
});

describe("totals", () => {
  const wanted = ["2026-12-01", "2026-12-02", "2026-12-03"];

  it("sums every known day and runs through the last one", () => {
    const days = { "2026-12-01": { new: 1, redownload: 3, update: 1 }, "2026-12-02": { new: 2, redownload: 0, update: 0 }, "2026-12-03": { new: 0, redownload: 0, update: 0 } };
    expect(totals(days, wanted)).toEqual({ new: 3, redownload: 3, update: 1, through: "2026-12-03", missing: [] });
  });

  it("ends before the first day without a report and names the missing ones", () => {
    const days = { "2026-12-01": { new: 1, redownload: 0, update: 0 }, "2026-12-03": { new: 2, redownload: 0, update: 0 } };
    expect(totals(days, wanted)).toMatchObject({ new: 3, through: "2026-12-01", missing: ["2026-12-02"] });
    expect(totals({}, wanted)).toMatchObject({ new: 0, through: null, missing: wanted });
  });
});
