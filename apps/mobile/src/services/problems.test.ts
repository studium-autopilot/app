import { describe, expect, it } from "vitest";
import { UniError, type DownloadDocumentResult, type LoginAttempt, type SyncReport } from "@studium-autopilot/uni";
import { closedServices, mostUrgent, outcomeOfDownload, problemOfAttempt, problemOfError, problemOfRead, problemOfSync, withClosed } from "./problems";

describe("outcomeOfDownload", () => {
  it("says how a tap download ended, also for problems of this one file", () => {
    const cases: [DownloadDocumentResult, string][] = [
      [{ kind: "ok", path: "Documents/x.pdf", newVersion: null }, "done"],
      [{ kind: "busy" }, "busy"],
      [{ kind: "gone" }, "gone"],
      [{ kind: "unknown-document" }, "gone"],
      // These ended in silence after "Wird geladen …".
      [{ kind: "failed", problem: "not-found" }, "gone"],
      [{ kind: "failed", problem: "no-access" }, "no-access"],
      [{ kind: "failed", problem: "too-large" }, "too-large"],
      [{ kind: "failed", problem: "not-a-file" }, "not-a-file"],
      [{ kind: "failed", problem: "incomplete" }, "failed"],
      [{ kind: "failed", problem: "unknown" }, "failed"],
      [{ kind: "failed", problem: "file-system" }, "storage-full"],
      [{ kind: "failed", problem: "network" }, "offline"],
      [{ kind: "stopped", stop: { reason: "offline" } }, "offline"],
      [{ kind: "stopped", stop: { reason: "vpn-required" } }, "vpn-required"],
      [{ kind: "stopped", stop: { reason: "unavailable", status: 503, until: 0 } }, "server"],
      [{ kind: "stopped", stop: { reason: "backoff", until: 0 } }, "rate-limited"],
      [{ kind: "stopped", stop: { reason: "aborted" } }, "failed"],
    ];
    for (const [result, outcome] of cases) expect([result, outcomeOfDownload(result)]).toEqual([result, outcome]);
  });
});

describe("outside the university network", () => {
  const closed: LoginAttempt = {
    kind: "done",
    outcome: { kind: "unavailable", passwordSent: false, step: "start", status: null, error: "vpn-required", trace: "-" },
  };
  const report = (stop: SyncReport["stop"]): SyncReport => ({
    startedAt: 0, finishedAt: 0, stop, folders: [], newVersions: [], removedCourses: 0, problems: { listings: {}, downloads: {} },
    deletedByStudent: 0, unknownTypes: {}, listed: 0, downloaded: 0, pending: { containers: 0, downloads: 0 },
  });

  it("is vpn-required on every path: a thrown read, a login, an Alma run, the sync", () => {
    expect(problemOfError(new UniError("vpn-required", { host: "ovidius.uni-tuebingen.de" }), "ilias")).toBe("vpn-required");
    expect(problemOfError(new UniError("vpn-required", { host: "alma.uni-tuebingen.de" }), "alma")).toBe("vpn-required");
    expect(problemOfAttempt(closed)).toBe("vpn-required");
    expect(problemOfRead({ kind: "login-failed", attempt: closed }, "alma")).toBe("vpn-required");
    expect(problemOfSync(report({ reason: "vpn-required" }))).toBe("vpn-required");
  });

  it("keeps the offline wording for a timeout and a network error", () => {
    expect(problemOfError(new UniError("timeout", { host: "ovidius.uni-tuebingen.de" }), "ilias")).toBe("offline");
    expect(problemOfError(new UniError("network", { host: "alma.uni-tuebingen.de" }), "alma")).toBe("offline");
    expect(problemOfSync(report({ reason: "offline" }))).toBe("offline");
  });

  it("goes before offline (the website answered, so the device is online) but after a login problem", () => {
    expect(mostUrgent(["offline", "vpn-required", "server"])).toBe("vpn-required");
    expect(mostUrgent(["vpn-required", "login-paused"])).toBe("login-paused");
    expect(mostUrgent(["vpn-required", "storage-full"])).toBe("storage-full");
  });

  it("names the services that answered vpn-required: ILIAS, Alma or both, none for none", () => {
    expect(closedServices({ ilias: true, alma: false })).toBe("ilias");
    expect(closedServices({ ilias: false, alma: true })).toBe("alma");
    expect(closedServices({ ilias: true, alma: true })).toBe("both");
    expect(closedServices({ ilias: false, alma: false })).toBeNull();
  });

  it("adds a service a tap download found closed to those the last refresh found", () => {
    expect(withClosed(null, "ilias")).toBe("ilias");
    expect(withClosed("ilias", "ilias")).toBe("ilias");
    expect(withClosed("alma", "ilias")).toBe("both");
    expect(withClosed("both", "ilias")).toBe("both");
  });
});
