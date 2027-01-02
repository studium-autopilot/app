import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { widgetBoard, widgetsFile } from "./windowsWidgets";

it("offers widgets only in the Store package on Windows 11", () => {
  const none = () => "";
  expect(widgetBoard("10.0.22000", true, none)).toBe("ready");
  expect(widgetBoard("10.0.26300", true, none)).toBe("ready");
  expect(widgetBoard("10.0.19045", true, none)).toBe("none");
  expect(widgetBoard("10.0.26300", false, none)).toBe("none");
});

it("knows a board too old to show them, by its newest package", () => {
  const key = (version: string) =>
    `HKEY_CURRENT_USER\\Software\\Packages\\MicrosoftWindows.Client.WebExperience_${version}_x64__cw5n1h2txyewy\r\n`;
  const board = (...versions: string[]) => widgetBoard("10.0.26300", true, () => versions.map(key).join(""));
  expect(board("424.1301.270.9")).toBe("old");
  expect(board("526.28801.60.0")).toBe("ready");
  // During an update both are there.
  expect(board("424.1301.270.9", "526.28801.60.0")).toBe("ready");
});

it("replaces the cards, leaves nothing beside them, and hands over only new ones", () => {
  const folder = mkdtempSync(join(tmpdir(), "sa-widgets-"));
  try {
    let handedOver = 0;
    const write = widgetsFile(join(folder, "windows-widgets.json"), () => void handedOver++);
    write("old");
    write("new");
    write("new");
    expect(handedOver).toBe(2);
    expect(readdirSync(folder)).toEqual(["windows-widgets.json"]);
    expect(readFileSync(join(folder, "windows-widgets.json"), "utf8")).toBe("new");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
