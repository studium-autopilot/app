import { describe, expect, it } from "vitest";
import { audienceProblem, audienceSummary } from "./testflight-check.mjs";

const philip = { name: "Team (Expo)", isInternalGroup: true, publicLinkEnabled: false, testerCount: 1 };
const tester = (testerCount, more = {}) => ({
  name: "Tester",
  isInternalGroup: false,
  publicLinkEnabled: false,
  testerCount,
  ...more,
});

describe("audienceProblem", () => {
  it("takes Philip's group alone, or with the Tester group of at most one tester", () => {
    expect(audienceProblem([philip])).toBeNull();
    expect(audienceProblem([philip, tester(0)])).toBeNull();
    expect(audienceProblem([philip, tester(1)])).toBeNull();
  });

  it("refuses a second tester, a public link, another external group or a second Tester group", () => {
    expect(audienceProblem([philip, tester(2)])).toMatch(/2 testers, expected at most 1/);
    expect(audienceProblem([philip, tester(1, { publicLinkEnabled: true })])).toMatch(/public link/);
    expect(audienceProblem([philip, tester(1, { name: "Freunde" })])).toMatch(/"Freunde"/);
    expect(audienceProblem([philip, tester(0), tester(1)])).toMatch(/only one external group/);
  });

  it("refuses when Philip's internal group is missing, doubled or not him alone", () => {
    expect(audienceProblem([tester(1)])).toMatch(/no internal group/);
    expect(audienceProblem([philip, { ...philip, name: "Zwei" }])).toMatch(/2 internal groups/);
    expect(audienceProblem([{ ...philip, testerCount: 2 }, tester(1)])).toMatch(/expected only Philip/);
  });
});

describe("audienceSummary", () => {
  it("names the groups and their testers", () => {
    expect(audienceSummary([philip])).toBe("1 internal group (1 tester)");
    expect(audienceSummary([philip, tester(0)])).toBe('1 internal group (1 tester), external "Tester" (0 testers)');
  });
});
