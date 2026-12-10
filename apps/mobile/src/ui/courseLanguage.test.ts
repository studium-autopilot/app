import { describe, expect, it } from "vitest";
import { courseLanguageSuffix, withCourseLanguage } from "./courseLanguage";

describe("teaching language marker", () => {
  it("stays quiet for German alone or missing values", () => {
    expect(courseLanguageSuffix(undefined)).toBeNull();
    expect(courseLanguageSuffix("")).toBeNull();
    expect(courseLanguageSuffix("   ")).toBeNull();
    expect(courseLanguageSuffix("deutsch")).toBeNull();
    expect(courseLanguageSuffix("Deutsch")).toBeNull();
    expect(withCourseLanguage("Vorlesung", "deutsch")).toBe("Vorlesung");
  });

  it("marks English and other non-German languages in lower-case brackets", () => {
    expect(courseLanguageSuffix("englisch")).toBe("(englisch)");
    expect(courseLanguageSuffix(" Englisch ")).toBe("(englisch)");
    expect(courseLanguageSuffix("deutsch, englisch")).toBe("(deutsch, englisch)");
    expect(withCourseLanguage("Vorlesung", "englisch")).toBe("Vorlesung (englisch)");
    expect(withCourseLanguage("Tutorium", "deutsch, englisch")).toBe("Tutorium (deutsch, englisch)");
  });
});
