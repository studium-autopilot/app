import { describe, expect, it } from "vitest";
import { reminderOffered } from "./assistantReminder";

describe("reminderOffered", () => {
  const offered = { available: true, linked: false, deleting: false, demo: false, demoShows: false, documents: true };

  it("waits for ILIAS's documents, which the card is about", () => {
    expect(reminderOffered(offered)).toBe(true);
    expect(reminderOffered({ ...offered, documents: false })).toBe(false);
  });

  it("keeps its other rules", () => {
    expect(reminderOffered({ ...offered, available: false })).toBe(false);
    expect(reminderOffered({ ...offered, linked: true })).toBe(false);
    expect(reminderOffered({ ...offered, deleting: true })).toBe(false);
    expect(reminderOffered({ ...offered, demo: true })).toBe(false);
    expect(reminderOffered({ ...offered, demo: true, demoShows: true })).toBe(true);
  });
});
