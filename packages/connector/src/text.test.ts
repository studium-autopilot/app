/** Connector instructions cover all Uni Tübingen programmes without hardcoding one faculty, within the 512-char client cap. */
import { describe, expect, it } from "vitest";
import { DECK_INSTRUCTIONS, INSTRUCTIONS } from "./text";

describe("personal connector instructions", () => {
  it.each([
    ["INSTRUCTIONS", INSTRUCTIONS],
    ["DECK_INSTRUCTIONS", DECK_INSTRUCTIONS],
  ])("%s names Uni Tübingen across programmes and fits within 512 characters", (_name, text) => {
    expect(text).toContain("Uni Tübingen");
    expect(text).not.toContain("Wirtschaftswissenschaft");
    expect(text.length).toBeLessThanOrEqual(512);
  });
});
