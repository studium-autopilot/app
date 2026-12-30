import type { Connection } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { HANDOFF_KEPT_MS, openHandoff } from "./planHandoff";

const NOON = Date.UTC(2026, 11, 29, 11);
const claude: Connection = {
  id: "grant-claude",
  client: "claude.ai",
  kind: "web",
  since: 0,
  refreshed: null,
  new: false,
  ended: null,
};
const handoff = { choice: "claude", at: NOON };

describe("the setup handed to an assistant", () => {
  it("still counts when the student comes back the same day", () => {
    expect(openHandoff({ linked: true, handoff, connections: [claude] }, NOON + HANDOFF_KEPT_MS - 1)).toBe(handoff);
  });

  it("is over after a day, without a link, and once no assistant is connected any more", () => {
    expect(openHandoff({ linked: true, handoff, connections: [claude] }, NOON + HANDOFF_KEPT_MS)).toBeNull();
    expect(openHandoff({ linked: false, handoff, connections: [claude] }, NOON)).toBeNull();
    expect(openHandoff({ linked: true, handoff, connections: [{ ...claude, ended: NOON }] }, NOON)).toBeNull();
    expect(openHandoff({ linked: true, handoff: null, connections: [claude] }, NOON)).toBeNull();
  });
});
