/** What Prüfungen's "Regeln" says where one number of retakes doesn't hold for an Orientierungsprüfung's modules (`OpenRetake`). */
import type { OpenRetake, OrientationRule } from "@studium-autopilot/core";

const ASK = "Frag dein Prüfungsamt, bevor du mit einem 3. Versuch rechnest";

/** `rule`: the Orientierungsprüfung's own, for the CP it asks for. */
export function openRetakeText(open: OpenRetake, rule: OrientationRule | undefined): string {
  switch (open.kind) {
    case "twoOfThree":
      return `Zwei der drei Module zählen dafür, und deren Prüfungen darfst du nur einmal wiederholen. Welche zwei das sind, legt die Ordnung nicht fest. ${ASK}`;
    case "oneExamOfModule":
      return `Nur die Klausur zur ${open.exam} zählt dafür. Du darfst sie einmal wiederholen, im Semester nach der Prüfung, die andere Klausur des Moduls zweimal`;
    case "notStated":
      return `Wie oft du sie wiederholen darfst, sagt die Ordnung seit der Änderung von ${open.since} nicht mehr. ${ASK}`;
    case "intermediateToo": {
      const ects = rule ? ` (${rule.requiredEcts} CP)` : "";
      const first = open.fixed
        ? `${open.fixed} und das zweite Modul der Orientierungsprüfung`
        : `Die Module der Orientierungsprüfung${ects}`;
      return `höchstens 2 Versuche, weil alle vier Grundmodule zur Zwischenprüfung gehören. ${first} wiederholst du im Semester nach der Prüfung, die übrigen spätestens im 2. Semester danach`;
    }
  }
}
