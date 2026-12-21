/** The stored profile as the app reads it: a degree's parts where they are a list of ids, and a profile from before parts as before. */
import { writeFields, type SyncRow } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { decodeProfile, profileOf } from "./profileRow";
import { PROVISIONAL_BELOW } from "./stamp";

describe("decodeProfile", () => {
  it("reads the parts of a degree made of parts", () => {
    const { profile } = decodeProfile({
      programme: "bed-wiwi-po2015",
      parts: ["bed-wiwi-po2015", "bed-englisch-po2015"],
      track: "open",
    });
    expect(profile.parts).toEqual(["bed-wiwi-po2015", "bed-englisch-po2015"]);
  });

  it("leaves a profile from before parts without them, exactly as it was", () => {
    const { profile } = decodeProfile({
      programme: "bed-wiwi-po2015",
      track: "withThesis",
      studyStart: "WS 2024/25",
      leaveSemesters: [],
    });
    expect("parts" in profile).toBe(false);
    expect(profile).toEqual({
      programme: "bed-wiwi-po2015",
      track: "withThesis",
      studyStart: "WS 2024/25",
      leaveSemesters: [],
    });
  });

  it("leaves damaged parts out, the programme kept", () => {
    expect(decodeProfile({ programme: "bed-wiwi-po2015", parts: "bed-wiwi-po2015" }).profile.parts).toBeUndefined();
    expect(
      decodeProfile({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", 3] }).profile.parts,
    ).toBeUndefined();
    expect(decodeProfile({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", 3] }).profile.programme).toBe(
      "bed-wiwi-po2015",
    );
  });
});

describe("a new device's first start before its first sync, and an older app's edit", () => {
  const BED = "bed-wiwi-po2015";
  const CHOICE = [["programme", "parts", "track"]];
  const write = (
    held: SyncRow | null,
    fields: Record<string, unknown>,
    t: number,
    device: string,
    together: string[][] = [],
  ) => writeFields(held, "profile", "profile", fields, { t, device }, t >= PROVISIONAL_BELOW, together);
  const provisional = PROVISIONAL_BELOW - 5_000;
  const real = 1_765_000_000_000;
  // The new device's first start chose the B.Ed. with "Mein Fach fehlt" before it had synced (provisional stamps).
  const firstStart = write(
    null,
    { programme: BED, parts: [BED], track: "withThesis", onboarded: true },
    provisional,
    "dNew",
    CHOICE,
  );

  it("keeps the older app's degree: the first start's parts give way to its edit of the same programme", () => {
    // The older app's Einstellungen edit of the same B.Ed., in the field form, which knows no parts.
    const merged = write(firstStart, { programme: BED, track: "withoutThesis" }, real, "dOld");
    const { profile } = profileOf(merged);
    expect(profile).toMatchObject({ programme: BED, track: "withoutThesis" });
    expect(profile.parts).toBeUndefined();
  });

  it("keeps parts the student chose in Einstellungen, also beside an older app's later edit of the same programme", () => {
    const chosen = write(firstStart, { programme: BED, parts: [BED], track: "withThesis" }, real, "dNew", CHOICE);
    expect(profileOf(chosen).profile.parts).toEqual([BED]);
    const older = write(chosen, { programme: BED, track: "withoutThesis" }, real + 1_000, "dOld");
    expect(profileOf(older).profile.parts).toEqual([BED]);
  });

  it("keeps a first start's parts while every answer of it is provisional", () => {
    expect(profileOf(firstStart).profile.parts).toEqual([BED]);
  });

  it("ignores malformed field stamps in ~ via fieldVersions validation", () => {
    const malformed = {
      programme: BED,
      parts: [BED],
      "~": { programme: [real, "dOld"], parts: [provisional] },
    };
    expect(decodeProfile(malformed).profile.parts).toEqual([BED]);
  });
});
