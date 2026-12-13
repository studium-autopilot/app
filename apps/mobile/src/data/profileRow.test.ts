/** The stored profile as the app reads it: a degree's parts where they are a list of ids, and a profile from before parts as before. */
import { describe, expect, it } from "vitest";
import { decodeProfile } from "./profileRow";

describe("decodeProfile", () => {
  it("reads the parts of a degree made of parts", () => {
    const { profile } = decodeProfile({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", "bed-englisch-po2015"], track: "open" });
    expect(profile.parts).toEqual(["bed-wiwi-po2015", "bed-englisch-po2015"]);
  });

  it("leaves a profile from before parts without them, exactly as it was", () => {
    const { profile } = decodeProfile({ programme: "bed-wiwi-po2015", track: "withThesis", studyStart: "WS 2024/25", leaveSemesters: [] });
    expect("parts" in profile).toBe(false);
    expect(profile).toEqual({ programme: "bed-wiwi-po2015", track: "withThesis", studyStart: "WS 2024/25", leaveSemesters: [] });
  });

  it("leaves damaged parts out, the programme kept", () => {
    expect(decodeProfile({ programme: "bed-wiwi-po2015", parts: "bed-wiwi-po2015" }).profile.parts).toBeUndefined();
    expect(decodeProfile({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", 3] }).profile.parts).toBeUndefined();
    expect(decodeProfile({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", 3] }).profile.programme).toBe("bed-wiwi-po2015");
  });
});
