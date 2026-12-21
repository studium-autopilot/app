import { describe, expect, it } from "vitest";
import { mayContainPassword, withoutPassword } from "./password";

describe("withoutPassword", () => {
  it("strips course passwords including full-width/bidi evasion and blanks indivisible titles", () => {
    expect(withoutPassword("S110 Übung (Passwort: Kunstwort-7Q)")).toBe("S110 Übung");
    expect(withoutPassword("Kurs Z | Einschreibeschlüssel: Kunstwort-7Q")).toBe("Kurs Z");
    expect(withoutPassword("Kurs Z ＰＡＳＳＷＯＲＴ：Kunstwort-7Q")).toBe("Kurs Z");
    expect(withoutPassword("B110 Statistik (Pass\u202Ewort: x7)")).toBe("B110 Statistik");
    expect(withoutPassword("Statistik (enrolment key: abc)")).toBe("Statistik");
    expect(withoutPassword("Passwort: Kunstwort-7Q")).toBe("");
    expect(withoutPassword("Kurs PW1234")).toBe("");
  });

  it("leaves ordinary course titles untouched", () => {
    for (const title of [
      "S110 PW-Statistik",
      "B200 Finanzierung - Key: Takeaways",
      "Passwortsicherheit (IT-Sicherheit)",
      "KW 42 Vorlesung",
    ]) {
      expect(withoutPassword(title)).toBe(title);
      expect(mayContainPassword(title)).toBe(false);
    }
  });
});
