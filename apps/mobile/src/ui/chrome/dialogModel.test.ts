import { describe, expect, it, vi } from "vitest";
import { alertModel, promptModel, sheetModel, staysOpen } from "./dialogModel";

describe("dialogModel", () => {
  it("maps action sheet roles, disabled rows and cancel option by index", () => {
    const sheet = sheetModel({
      options: ["Abbrechen", "Bearbeiten", "Gesperrt", "Löschen"],
      cancelButtonIndex: 0,
      destructiveButtonIndex: 3,
      disabledButtonIndices: [2],
      title: "Kurs",
    });
    expect(sheet.cancel).toEqual({ index: 0, label: "Abbrechen", role: "cancel", disabled: false });
    expect(sheet.rows.map(({ index, role, disabled }) => [index, role, disabled])).toEqual([
      [1, "default", false],
      [2, "default", true],
      [3, "destructive", false],
    ]);
    expect(sheetModel({ options: ["Teilen"] }).cancel).toBeNull();
  });

  it("maps prompt buttons, secure mode and submit callback", () => {
    const save = vi.fn();
    const prompt = promptModel(
      "Stapel umbenennen",
      undefined,
      [
        { text: "Abbrechen", style: "cancel" },
        { text: "Sichern", onPress: save },
      ],
      "plain-text",
      "Makro",
    );
    expect(prompt).toMatchObject({
      title: "Stapel umbenennen",
      secure: false,
      initial: "Makro",
      cancel: 0,
      submit: 1,
      field: true,
    });
    prompt.buttons[1]?.run("Mikro");
    expect(save).toHaveBeenCalledWith("Mikro");
    expect(promptModel("PIN", undefined, [{ text: "Abbrechen", style: "cancel" }], "secure-text")).toMatchObject({
      secure: true,
      initial: "",
      cancel: 0,
      submit: null,
    });
  });

  it("keeps security alerts open on dismiss when no button cancels", () => {
    const noCancel = alertModel("Neue Verbindung: claude.ai", "Warst du das?", [
      { text: "Nein, trennen", style: "destructive" },
      { text: "Ja" },
    ]);
    expect(noCancel.cancel).toBeNull();
    expect(staysOpen(noCancel)).toBe(true);
    expect(
      staysOpen(alertModel("Abmelden?", undefined, [{ text: "Abbrechen", style: "cancel" }, { text: "Abmelden" }])),
    ).toBe(false);
    expect(staysOpen(alertModel("Gesichert", undefined, undefined))).toBe(false);
  });
});
