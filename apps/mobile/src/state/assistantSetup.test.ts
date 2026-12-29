import type { Connection } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { SETUP_KEPT_MS, setupToResume, type AssistantSetup } from "./assistantSetup";

const NOW = 1_800_000_000_000;
const SETUP: AssistantSetup = {
  choice: "claude",
  byHand: false,
  at: 2,
  opened: false,
  before: ["old"],
  savedAt: NOW - 60_000,
};
const connection = (id: string, ended: number | null = null): Connection => ({
  id,
  client: "claude.ai",
  kind: "web",
  since: NOW,
  refreshed: null,
  new: true,
  ended,
});

describe("setupToResume", () => {
  it("goes on where the student left the guide", () => {
    expect(setupToResume({ linked: true, setup: SETUP, connections: [connection("old")] }, NOW)).toBe(SETUP);
  });

  it("is over once a connection came that wasn't there when the guide began", () => {
    const connections = [connection("old"), connection("came")];
    expect(setupToResume({ linked: true, setup: SETUP, connections }, NOW)).toBeNull();
  });

  it("goes on when the new connection already ended", () => {
    expect(setupToResume({ linked: true, setup: SETUP, connections: [connection("came", NOW)] }, NOW)).toBe(SETUP);
  });

  it("drops one from another day, and one whose link is gone", () => {
    const old = { ...SETUP, savedAt: NOW - SETUP_KEPT_MS };
    expect(setupToResume({ linked: true, setup: old, connections: [] }, NOW)).toBeNull();
    expect(setupToResume({ linked: false, setup: SETUP, connections: [] }, NOW)).toBeNull();
    expect(setupToResume({ linked: true, setup: null, connections: [] }, NOW)).toBeNull();
  });
});
