import { describe, expect, it } from "vitest";
import { stepTitle } from "./stepTitle";

describe("stepTitle", () => {
  it("asks where the documents go on iOS, which has two places", () => {
    expect(stepTitle("storage", false)).toBe("Wo sollen deine Unterlagen liegen?");
    expect(stepTitle("programme", false)).toBe("Was studierst du?");
    expect(stepTitle("welcome", false)).toBeNull();
  });

  it("says where they will go in the Windows app, which has one (the folder is empty yet); the other steps ask as on iOS", () => {
    expect(stepTitle("storage", true)).toBe("Hier landen deine Unterlagen");
    expect(stepTitle("login", true)).toBe("Mit der Uni verbinden");
  });
});
