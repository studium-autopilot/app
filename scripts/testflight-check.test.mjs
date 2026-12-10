import { describe, expect, it } from "vitest";
import { audienceProblem, compareVersions, fetchBetaGroups, uploadBuild, uploadProblem, versionProblem } from "./testflight-check.mjs";

describe("versionProblem", () => {
  // 25.11.2026: 1.0.0 was READY_FOR_SALE, and build 7 of 1.0.0 failed in Apple's processing after EAS called it submitted.
  const released = [{ versionString: "1.0.0", appStoreState: "READY_FOR_SALE", appVersionState: "READY_FOR_DISTRIBUTION" }];

  it("refuses the released version and any lower one, and names the fix", () => {
    expect(versionProblem("1.0.0", released)).toMatch(/isn't higher than 1\.0\.0.*Raise `version`/s);
    expect(versionProblem("0.9", released)).toMatch(/isn't higher than 1\.0\.0/);
  });

  it("takes a higher version, numbers compared as numbers", () => {
    expect(versionProblem("1.0.1", released)).toBeNull();
    expect(versionProblem("1.10.0", [{ versionString: "1.9.0", appStoreState: "READY_FOR_SALE" }])).toBeNull();
  });

  it("takes builds of a version not approved yet, in review or rejected", () => {
    for (const appStoreState of ["PREPARE_FOR_SUBMISSION", "WAITING_FOR_REVIEW", "IN_REVIEW", "REJECTED"]) {
      expect(versionProblem("1.0.0", [{ versionString: "1.0.0", appStoreState }])).toBeNull();
    }
    expect(versionProblem("1.0.0", [])).toBeNull();
  });

  it("goes by the highest approved version", () => {
    const versions = [...released, { versionString: "1.1.0", appStoreState: "PENDING_DEVELOPER_RELEASE" }];
    expect(versionProblem("1.0.5", versions)).toMatch(/than 1\.1\.0/);
  });

  it("compares versions of different lengths", () => {
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.0.1", "1.0")).toBeGreaterThan(0);
  });
});

describe("uploadProblem", () => {
  const upload = (createdDate, state, errors = [], build = "7") => ({
    attributes: { cfBundleShortVersionString: "1.0.0", cfBundleVersion: build, createdDate, state: { state, errors } },
  });
  const since = "2026-11-25T15:30:00+01:00";
  const before = upload("2026-11-24T05:47:42-08:00", "COMPLETE");

  it("is pending while no upload since then is there or Apple still processes it", () => {
    expect(uploadProblem([before], since)).toBe("pending");
    expect(uploadProblem([upload("2026-11-25T06:57:59-08:00", "PROCESSING"), before], since)).toBe("pending");
  });

  it("is fine once Apple took it", () => {
    expect(uploadProblem([upload("2026-11-25T06:57:59-08:00", "COMPLETE"), before], since)).toBeNull();
  });

  it("says Apple's errors when it failed", () => {
    const failed = upload("2026-11-25T06:57:59-08:00", "FAILED", [
      { code: "90186", description: "Invalid Pre-Release Train. The train version '1.0.0' is closed for new build submissions" },
    ]);
    expect(uploadProblem([failed, before], since)).toBe(
      "App Store Connect refused 1.0.0 (7), so it won't show in TestFlight:\n" +
        "  90186: Invalid Pre-Release Train. The train version '1.0.0' is closed for new build submissions",
    );
  });

  // A FAILED state without `errors` threw a TypeError instead of saying Apple refused the build.
  it("says Apple refused it when it failed without listing errors", () => {
    const failed = { attributes: { cfBundleShortVersionString: "1.0.0", cfBundleVersion: "7", createdDate: "2026-11-25T07:00:00-08:00", state: { state: "FAILED" } } };
    expect(uploadProblem([failed], since)).toBe("App Store Connect refused 1.0.0 (7), so it won't show in TestFlight:\n  (Apple gave no reason)");
  });

  it("looks at the first upload since then, not a later one", () => {
    const first = upload("2026-11-25T07:00:00-08:00", "FAILED", [{ code: "1", description: "x" }]);
    const later = upload("2026-11-25T08:00:00-08:00", "COMPLETE");
    expect(uploadProblem([later, first, before], since)).toMatch(/refused/);
  });

  // release.sh build writes the number into the ledger, where release.sh status finds the TestFlight build's commit.
  it("names the build number of the first upload since then, none before one", () => {
    const first = upload("2026-11-25T07:00:00-08:00", "COMPLETE", [], "15");
    const later = upload("2026-11-25T08:00:00-08:00", "COMPLETE", [], "16");
    expect(uploadBuild([later, first, before], since)).toBe("15");
    expect(uploadBuild([before], since)).toBeUndefined();
  });
});

// "1.0.0-beta" compared as NaN: every comparison with it said "not lower", so a build of it was never refused.
describe("versions that aren't dotted numbers", () => {
  const released = [{ versionString: "1.0.0", appStoreState: "READY_FOR_SALE" }];

  it("are refused as the version to build, and named", () => {
    expect(versionProblem("1.0.0-beta", released)).toMatch(/^version "1.0.0-beta" isn't a dotted number/);
    expect(versionProblem("", released)).toMatch(/isn't a dotted number/);
  });

  it("among Apple's approved versions don't block a dotted one", () => {
    expect(versionProblem("1.0.1", [...released, { versionString: "2.0 (x)", appStoreState: "READY_FOR_SALE" }])).toBeNull();
  });

  it("make compareVersions throw instead of answering NaN", () => {
    expect(() => compareVersions("1.0.0-beta", "1.0.0")).toThrow(/not dotted numbers/);
  });
});

describe("audienceProblem", () => {
  const solo = { name: "Team (Expo)", isInternalGroup: true, publicLinkEnabled: false, testerCount: 1 };

  it("passes only when TestFlight has one internal group with one tester and no public link", () => {
    expect(audienceProblem([solo])).toBeNull();
  });

  it("refuses external groups, public links, extra groups, or wrong tester counts", () => {
    expect(audienceProblem([solo, { name: "Beta (öffentlicher Link)", isInternalGroup: false, publicLinkEnabled: true, testerCount: 2 }])).toMatch(
      /external group "Beta \(öffentlicher Link\)"/,
    );
    expect(audienceProblem([{ ...solo, publicLinkEnabled: true }])).toMatch(/public link enabled/);
    expect(audienceProblem([])).toMatch(/no internal group/);
    expect(audienceProblem([solo, { ...solo, name: "Extra" }])).toMatch(/2 groups/);
    expect(audienceProblem([{ ...solo, testerCount: 2 }])).toMatch(/2 testers, expected only Philip \(1\)/);
    expect(audienceProblem([{ ...solo, testerCount: 0 }])).toMatch(/0 testers, expected only Philip \(1\)/);
  });

  it("reads beta groups and each group's tester count from the API helper", async () => {
    const get = async (route) =>
      route.includes("/betaGroups?")
        ? [{ id: "g1", attributes: { name: "Team (Expo)", isInternalGroup: true, publicLinkEnabled: null } }]
        : [{ id: "t1", attributes: { state: "INSTALLED" } }];
    expect(await fetchBetaGroups(get)).toEqual([solo]);
  });
});
