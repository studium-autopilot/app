import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../../state/connections";
import { vpnClosed } from "./vpnClosed";

type Refresh = ConnectionsSnapshot["refresh"];

function state(refresh: Partial<Refresh>, stored = true): Pick<ConnectionsSnapshot, "refresh" | "uniLogin"> {
  return {
    uniLogin: { state: stored ? "verified" : "none", stored, userName: null, pausedUntil: null, interactive: null },
    refresh: {
      running: false,
      step: null,
      progress: null,
      connected: false,
      downloaded: 0,
      runs: 0,
      counted: false,
      watched: false,
      silent: false,
      reading: false,
      outcome: "failed",
      lastSuccessAt: null,
      feedsReadAt: { ilias: null, alma: null },
      documentsReadAt: null,
      problem: "vpn-required",
      closed: "ilias",
      ...refresh,
    },
  };
}

describe("vpnClosed", () => {
  it("names the services the finished refresh found closed", () => {
    expect(vpnClosed(state({}))).toBe("ilias");
    expect(vpnClosed(state({ closed: "both" }))).toBe("both");
    expect(vpnClosed(state({ closed: null }))).toBe("both");
  });

  it("stays while the open app's own check runs, or it would blink at every try without eduVPN", () => {
    expect(vpnClosed(state({ running: true, silent: true, outcome: null }))).toBe("ilias");
  });

  // Philip, 13.12.: the last refresh's finding showed at every app start and pull until the new run, which then went through.
  it("shows nothing while a refresh runs, before it reached ILIAS or Alma too", () => {
    expect(vpnClosed(state({ running: true, connected: false, outcome: null }))).toBeNull();
    expect(vpnClosed(state({ running: true, connected: true, outcome: null }))).toBeNull();
  });

  it("shows nothing for another problem or without a login", () => {
    expect(vpnClosed(state({ problem: "offline", closed: null }))).toBeNull();
    expect(vpnClosed(state({}, false))).toBeNull();
  });
});
