import { describe, expect, it } from "vitest";
import { REMINDER_DAYS, reminderDue, reminderOffered } from "./assistantReminder";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 5, 10);
const unlinked = { available: true, linked: false, deleting: false, demo: false, demoShows: false };

describe("the reminder to link an assistant", () => {
  it("is offered only to a device that can link and has no link", () => {
    expect(reminderOffered(unlinked)).toBe(true);
    expect(reminderOffered({ ...unlinked, available: false })).toBe(false);
    expect(reminderOffered({ ...unlinked, linked: true })).toBe(false);
    expect(reminderOffered({ ...unlinked, deleting: true })).toBe(false);
  });

  it("stays out of the demo unless the harness asks for it", () => {
    expect(reminderOffered({ ...unlinked, demo: true })).toBe(false);
    expect(reminderOffered({ ...unlinked, demo: true, demoShows: true })).toBe(true);
  });

  it("shows at once when it was never put away", () => {
    expect(reminderDue({ putAwayAt: null }, NOW)).toBe(true);
  });

  it("comes back 14 days after it was put away, not before", () => {
    expect(REMINDER_DAYS).toBe(14);
    expect(reminderDue({ putAwayAt: NOW - 14 * DAY + 1 }, NOW)).toBe(false);
    expect(reminderDue({ putAwayAt: NOW - 14 * DAY }, NOW)).toBe(true);
    expect(reminderDue({ putAwayAt: NOW - 40 * DAY }, NOW)).toBe(true);
  });

  it("never shows where it isn't offered", () => {
    expect(reminderDue(null, NOW)).toBe(false);
  });
});
