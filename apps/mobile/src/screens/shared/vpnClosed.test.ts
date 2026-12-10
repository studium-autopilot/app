import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../../state/connections";
import { vpnClosed } from "./vpnClosed";

type Refresh = ConnectionsSnapshot["refresh"];

const REST: Refresh = { running: false, step: null, progress: null, connected: false, watched: false, outcome: "failed", lastSuccessAt: null, problem: "vpn-required", closed: "ilias" };

const shown = (refresh: Partial<Refresh>, stored = true) =>
  vpnClosed({ refresh: { ...REST, ...refresh }, uniLogin: { state: "verified", stored, userName: "x", pausedUntil: null, interactive: null } });

describe("the eduVPN notice", () => {
  it("names the services the last refresh found closed", () => {
    expect(shown({})).toBe("ilias");
    expect(shown({ closed: null })).toBe("both");
  });

  it("stays while a refresh runs that hasn't reached ILIAS or Alma yet", () => {
    expect(shown({ running: true, step: "calendar" })).toBe("ilias");
  });

  it("goes as soon as the running refresh reached ILIAS or Alma, not when it ends (Philip, 30.11.)", () => {
    expect(shown({ running: true, step: "documents", connected: true, progress: { done: 13, total: 13 } })).toBeNull();
  });

  it("comes back when the run ended with the network still closed", () => {
    expect(shown({ running: false, connected: true })).toBe("ilias");
  });

  it("nothing for another problem or without a login", () => {
    expect(shown({ problem: "offline", closed: null })).toBeNull();
    expect(shown({}, false)).toBeNull();
  });
});
