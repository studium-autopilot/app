import { describe, expect, it } from "vitest";
import { updateText } from "./updateText";

// Thursday 12 November 2026 in Berlin.
const TODAY = "2026-11-12";
const at = (iso: string) => new Date(iso);

describe("updateText", () => {
  it("names the running update by when it was published, in Berlin time", () => {
    expect(updateText({ enabled: true, embedded: false, createdAt: at("2026-11-12T01:40:00Z") }, TODAY)).toBe("Update von heute, 02:40");
    expect(updateText({ enabled: true, embedded: false, createdAt: at("2026-11-11T20:15:00Z") }, TODAY)).toBe("Update von gestern, 21:15");
    expect(updateText({ enabled: true, embedded: false, createdAt: at("2026-11-09T13:32:00Z") }, TODAY)).toMatch(/^Update vom Mo 09\.11\., 14:32$/);
  });

  it("says when the app still runs what it was installed with, and nothing where updates are off", () => {
    expect(updateText({ enabled: true, embedded: true, createdAt: at("2026-11-10T08:00:00Z") }, TODAY)).toBe("Stand der Installation");
    expect(updateText({ enabled: false, embedded: true, createdAt: null }, TODAY)).toBeUndefined();
  });
});
