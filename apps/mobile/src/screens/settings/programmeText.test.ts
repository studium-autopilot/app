import { OTHER_PROGRAMME } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { OTHER_PROGRAMME_LABEL, otherProgrammeLine, programmeName, requestState } from "./programmeText";

const MISSING = "M.A. Cultures of the Global South";
const BUNDLED = "B.Sc. Economics and Business Administration";

describe("programmeName", () => {
  it("keeps the stored requested programme name across pending, sent, refused and now-bundled states", () => {
    const profile = { programme: OTHER_PROGRAMME };
    expect(programmeName(profile, null)).toBe(OTHER_PROGRAMME_LABEL);
    expect(programmeName(profile, { programme: MISSING, sent: false })).toBe(MISSING);
    expect(programmeName(profile, { programme: MISSING, sent: true })).toBe(MISSING);
    expect(programmeName(profile, { programme: MISSING, sent: false, refused: true })).toBe(MISSING);
    expect(programmeName(profile, { programme: BUNDLED, sent: false })).toBe(BUNDLED);
  });
});

describe("requestState", () => {
  it("reports pending and sent states only for active unbundled requests when sending is enabled", () => {
    expect(requestState(null, true)).toBeNull();
    expect(requestState({ programme: MISSING, sent: false }, false)).toBeNull();
    expect(requestState({ programme: MISSING, sent: false }, true)).toBe("Wunsch geht raus, sobald du online bist.");
    expect(requestState({ programme: MISSING, sent: true }, true)).toBe("Wunsch ist angekommen.");
  });

  it("suppresses both pending and sent notices after a terminal refusal", () => {
    expect(requestState({ programme: MISSING, sent: false, refused: true }, true)).toBeNull();
    expect(requestState({ programme: MISSING, sent: false, refused: true }, false)).toBeNull();
  });

  it("suppresses pending and sent notices once the requested programme is bundled in the app", () => {
    expect(requestState({ programme: BUNDLED, sent: false }, true)).toBeNull();
    expect(requestState({ programme: BUNDLED, sent: true }, true)).toBeNull();
  });
});

describe("otherProgrammeLine", () => {
  it("shows missing notice and request state for an unbundled programme", () => {
    const pending = otherProgrammeLine({ programme: MISSING, sent: false }, true);
    expect(pending).toContain(`${MISSING} ist noch nicht in der App.`);
    expect(pending).toContain("Wunsch geht raus, sobald du online bist.");

    const sent = otherProgrammeLine({ programme: MISSING, sent: true }, true);
    expect(sent).toContain(`${MISSING} ist noch nicht in der App.`);
    expect(sent).toContain("Wunsch ist angekommen.");
  });

  it("keeps the chosen programme name without claiming pending or sent after a terminal refusal", () => {
    const line = otherProgrammeLine({ programme: MISSING, sent: false, refused: true }, true);
    expect(line).toContain(`${MISSING} ist noch nicht in der App.`);
    expect(line).not.toContain("Wunsch geht raus, sobald du online bist.");
    expect(line).not.toContain("Wunsch ist angekommen.");
  });

  it("tells the student the programme is now in the app instead of missing or pending when bundled", () => {
    for (const request of [
      { programme: BUNDLED, sent: false },
      { programme: BUNDLED, sent: true },
      { programme: BUNDLED, sent: false, refused: true as const },
    ]) {
      for (const sends of [true, false]) {
        const line = otherProgrammeLine(request, sends);
        expect(line).toContain(`${BUNDLED} ist jetzt in der App.`);
        expect(line).toContain("Studiengang ändern");
        expect(line).not.toContain("noch nicht in der App");
        expect(line).not.toContain("Wunsch geht raus, sobald du online bist.");
        expect(line).not.toContain("Wunsch ist angekommen.");
      }
    }
  });
});
