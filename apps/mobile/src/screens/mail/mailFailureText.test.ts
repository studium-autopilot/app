import type { MailFailure } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { moveFailureText, restoreFailureText, sendFailureText } from "./mailFailureText";

describe("why a mail wasn't sent", () => {
  it("says what to do and never shows a server's code", () => {
    const cases: [MailFailure, RegExp][] = [
      [{ kind: "recipients-refused", addresses: ["anna@example.org"] }, /anna@example\.org nicht an\. Prüf/],
      [{ kind: "too-large", bytes: 61_000_000 }, /Entferne einen Anhang/],
      [{ kind: "refused", code: "554 5.7.1" }, /Ändere den Text/],
      [{ kind: "refused", code: "553 5.7.1" }, /Adresse bei Von/],
      [{ kind: "refused", code: "501 5.1.7" }, /Adresse bei Von/],
      [{ kind: "unavailable", error: "network" }, /Internetverbindung/],
      [{ kind: "unavailable", error: null }, /in ein paar Minuten/],
      [{ kind: "login-failed", attempt: { kind: "refused", reason: "rejected" } }, /Uni-Login abgelehnt/],
    ];
    for (const [failure, says] of cases) {
      const text = sendFailureText(failure);
      expect(text).toMatch(says);
      expect(text).toContain("Die Mail ist nicht verschickt");
      expect(text).not.toMatch(/\b5\d\d\b|\d\.\d\.\d/);
    }
  });

  it("names the folder that is gone, and the trash only where the mail was to go there", () => {
    const gone = { kind: "no-trash" } as const;
    expect(moveFailureText(gone, "Praktikum", 1)).toContain("„Praktikum“");
    expect(moveFailureText(gone, "Praktikum", 1)).not.toContain("Papierkorb");
    expect(moveFailureText(gone, null, 1)).toContain("Papierkorb");
    expect(restoreFailureText(gone, "Praktikum", 2)).toMatch(/^Nicht zurückgeholt, die Mails liegen in „Praktikum“\./);
    expect(restoreFailureText(gone, "Praktikum", 2)).not.toContain("Papierkorb");
  });

  it("doesn't claim a mail wasn't sent when nobody knows", () => {
    expect(sendFailureText({ kind: "interrupted" })).not.toContain("nicht verschickt");
  });

  it("doesn't claim where a mail lies when taking it back broke off", () => {
    for (const mails of [1, 2]) {
      const text = restoreFailureText({ kind: "interrupted" }, "Archiv", mails);
      expect(text).not.toContain("Nicht zurückgeholt");
      expect(text).toMatch(/^Die Verbindung ist beim Zurückholen abgebrochen\. Ob .* noch in „Archiv“ .* neu lädst\.$/);
    }
  });
});
