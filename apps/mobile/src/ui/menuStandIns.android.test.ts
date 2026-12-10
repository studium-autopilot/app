import { afterEach, describe, expect, it, vi } from "vitest";
import { closeDialog, shownDialog, type ShownDialog } from "./dialogQueue";

// Android's stand-ins for the SwiftUI menus: only their logic, the views need a device.
vi.mock("react-native", () => ({ Pressable: "Pressable", View: "View", StyleSheet: { create: <T,>(styles: T) => styles }, Platform: { OS: "android" } }));
vi.mock("./actionSheet", async () => await import("./actionSheet.android"));
vi.mock("./prompt", async () => await import("./prompt.android"));
vi.mock("./Text", () => ({ Txt: "Txt" }));
vi.mock("./Icon", () => ({ Icon: "Icon" }));
vi.mock("./useLayout", () => ({ useLayout: () => ({ pad: 16 }) }));

const { choose } = await import("./MenuRow.android");

describe("Android's menu rows and buttons", () => {
  afterEach(() => {
    for (let entry = shownDialog(); entry; entry = shownDialog()) closeDialog(entry);
  });

  const options = [
    { key: "running", label: "läuft" },
    { key: "passed", label: "bestanden" },
  ] as const;

  function tap(index: number | null) {
    const entry = shownDialog() as ShownDialog;
    if (entry.dialog.kind !== "sheet") throw new Error("no sheet shown");
    closeDialog(entry);
    entry.dialog.choose(index);
  }

  it("list the choices in the sheet with the current one ticked, and change to the one tapped", () => {
    const onChange = vi.fn();
    choose("Status", "running", options, onChange);
    const sheet = shownDialog()?.dialog;
    expect(sheet?.kind === "sheet" ? sheet.sheet.rows.map((row) => row.label) : null).toEqual(["✓ läuft", "bestanden"]);
    expect(sheet?.kind === "sheet" ? sheet.sheet.cancel?.label : null).toBe("Abbrechen");
    tap(1);
    expect(onChange).toHaveBeenCalledWith("passed");
  });

  it("change nothing for the current choice, Abbrechen or a dismissed sheet", () => {
    const onChange = vi.fn();
    for (const index of [0, 2, null]) {
      choose("Status", "running", options, onChange);
      tap(index);
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("tick nothing while nothing is chosen", () => {
    choose("Status", null, options, () => undefined);
    const sheet = shownDialog()?.dialog;
    expect(sheet?.kind === "sheet" ? sheet.sheet.rows.map((row) => row.label) : null).toEqual(["läuft", "bestanden"]);
  });
});
