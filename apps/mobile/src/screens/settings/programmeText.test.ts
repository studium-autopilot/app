import { OTHER_PROGRAMME } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { missingProgrammeAction, missingProgrammeNote, OTHER_PROGRAMME_LABEL, otherProgrammeLine, programmeName, requestState } from "./programmeText";

describe("a programme the app doesn't have", () => {
  it("is named in the student's words where this device asked, else by the row's label", () => {
    expect(programmeName({ programme: OTHER_PROGRAMME }, { programme: "Psychologie (B.Sc.)", sent: false })).toBe("Psychologie (B.Sc.)");
    expect(programmeName({ programme: OTHER_PROGRAMME }, null)).toBe(OTHER_PROGRAMME_LABEL);
  });

  it("leaves a known programme its catalog name, whatever was asked before", () => {
    expect(programmeName({ programme: "bsc-ie-po2023" }, { programme: "Psychologie", sent: true })).toBe("B.Sc. International Economics");
  });

  it("says where the request is", () => {
    expect(requestState(null, true)).toBeNull();
    expect(requestState({ programme: "Jura", sent: false }, true)).toBe("Wunsch geht raus, sobald du online bist.");
    expect(requestState({ programme: "Jura", sent: true }, true)).toBe("Wunsch ist angekommen.");
  });

  it("promises nothing in the Windows app, which never sends the request", () => {
    expect(requestState({ programme: "Jura", sent: false }, false)).toBeNull();
    expect(otherProgrammeLine({ programme: "Jura", sent: false }, false)).toBe(
      "Jura ist noch nicht in der App. Module, Noten, ECTS und Lernplan folgen mit dem Studiengang.",
    );
    expect(missingProgrammeNote(false)).not.toMatch(/Entwickler|online/);
    expect(missingProgrammeAction(false)).toBe("Übernehmen");
    expect(missingProgrammeAction(true)).toBe("Senden");
    expect(missingProgrammeNote(true)).toMatch(/^Geht ohne deinen Namen an den Entwickler, sobald du online bist\. Bis er/);
  });

  it("tells on Studium what is missing", () => {
    expect(otherProgrammeLine({ programme: "Jura", sent: true }, true)).toBe(
      "Jura ist noch nicht in der App. Module, Noten, ECTS und Lernplan folgen mit dem Studiengang. Wunsch ist angekommen.",
    );
    expect(otherProgrammeLine(null, true)).toBe("Dein Studiengang ist noch nicht in der App. Module, Noten, ECTS und Lernplan folgen mit dem Studiengang.");
  });
});
