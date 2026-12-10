import { describe, expect, it, vi } from "vitest";
import { alertModel, promptModel, sheetModel, staysOpen } from "./dialogModel";

describe("sheetModel", () => {
  it("keeps every option in its order with its index and role, and sets the cancel option apart", () => {
    const sheet = sheetModel({ options: ["Bearbeiten", "Löschen", "Abbrechen"], destructiveButtonIndex: 1, cancelButtonIndex: 2, title: "Kurs" });
    expect(sheet).toEqual({
      title: "Kurs",
      rows: [
        { index: 0, label: "Bearbeiten", role: "default", disabled: false },
        { index: 1, label: "Löschen", role: "destructive", disabled: false },
      ],
      cancel: { index: 2, label: "Abbrechen", role: "cancel", disabled: false },
    });
  });

  it("takes several destructive options, disabled ones, a message, and a cancel option that isn't last", () => {
    const sheet = sheetModel({ options: ["Abbrechen", "A", "B", "C"], cancelButtonIndex: 0, destructiveButtonIndex: [1, 3], disabledButtonIndices: [2], message: "3 Unterlagen" });
    expect(sheet.message).toBe("3 Unterlagen");
    expect(sheet.rows.map(({ index, role, disabled }) => [index, role, disabled])).toEqual([
      [1, "destructive", false],
      [2, "default", true],
      [3, "destructive", false],
    ]);
    expect(sheet.cancel?.index).toBe(0);
  });

  it("has no cancel row when the caller gives none", () => {
    expect(sheetModel({ options: ["Teilen"] })).toEqual({ rows: [{ index: 0, label: "Teilen", role: "default", disabled: false }], cancel: null });
  });
});

describe("promptModel", () => {
  it("keeps the buttons in order, Return on the last that doesn't cancel, back on the cancel button", () => {
    const save = vi.fn();
    const prompt = promptModel("Stapel umbenennen", undefined, [{ text: "Abbrechen", style: "cancel" }, { text: "Sichern", onPress: save }], "plain-text", "Makro");
    expect(prompt).toMatchObject({ title: "Stapel umbenennen", secure: false, initial: "Makro", cancel: 0, submit: 1 });
    expect(prompt.buttons.map(({ label, role }) => [label, role])).toEqual([
      ["Abbrechen", "cancel"],
      ["Sichern", "default"],
    ]);
    prompt.buttons[1]?.run("Mikro");
    expect(save).toHaveBeenCalledWith("Mikro");
    expect(() => prompt.buttons[0]?.run("x")).not.toThrow();
  });

  it("hides a secure field's text, starts empty without a default, and has no cancel or submit where no button is one", () => {
    expect(promptModel("PIN", "Für das Gerät", [{ text: "Abbrechen", style: "cancel" }], "secure-text")).toMatchObject({ message: "Für das Gerät", secure: true, initial: "", cancel: 0, submit: null });
    expect(promptModel("Name", undefined, [{ text: "OK" }])).toMatchObject({ cancel: null, submit: 0 });
  });
});

describe("alertModel", () => {
  it("is a dialog without a field: Escape runs the cancel button, the last other button is the main one", () => {
    const sure = vi.fn();
    const alert = alertModel("Abmelden?", "Das löscht den Uni-Login.", [{ text: "Abbrechen", style: "cancel" }, { text: "Abmelden", style: "destructive", onPress: sure }]);
    expect(alert).toMatchObject({ title: "Abmelden?", message: "Das löscht den Uni-Login.", field: false, cancel: 0, submit: 1 });
    alert.buttons[1]?.run("");
    expect(sure).toHaveBeenCalledOnce();
  });

  it("without buttons is one OK, which Escape runs too, as an alert can't close without an answer", () => {
    expect(alertModel("Gesichert", undefined, undefined)).toMatchObject({ buttons: [{ label: "OK", role: "default" }], cancel: 0, submit: 0, field: false });
  });

  it("with a lone button lets Escape run it, and leaves a choice of two without a cancel to a button", () => {
    const done = vi.fn();
    const lone = alertModel("Fertig", undefined, [{ text: "Weiter", onPress: done }]);
    expect(lone.cancel).toBe(0);
    lone.buttons[0]?.run("");
    expect(done).toHaveBeenCalledOnce();
    expect(alertModel("Wohin?", undefined, [{ text: "Hier" }, { text: "Dort" }]).cancel).toBeNull();
  });

  it("stays open on Escape or a click beside it while none of its buttons cancels (the new connection's question)", () => {
    expect(staysOpen(alertModel("Neue Verbindung: claude.ai", "Warst du das?", [{ text: "Nein, trennen", style: "destructive" }, { text: "Ja" }]))).toBe(true);
    expect(staysOpen(alertModel("Abmelden?", undefined, [{ text: "Abbrechen", style: "cancel" }, { text: "Abmelden" }]))).toBe(false);
    expect(staysOpen(alertModel("Gesichert", undefined, undefined))).toBe(false);
    expect(staysOpen(promptModel("Umbenennen", undefined, [{ text: "OK" }]))).toBe(false);
  });

  it("keeps the prompt's field", () => {
    expect(promptModel("Umbenennen", undefined, [{ text: "OK" }]).field).toBe(true);
  });
});
