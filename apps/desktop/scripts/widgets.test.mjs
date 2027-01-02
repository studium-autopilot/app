import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { TASK_CLASS_ID, WIDGETS_CLASS_ID } from "./storeExtensions.mjs";
import { WIDGETS_LIBRARY } from "./widgetsLibrary.mjs";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

it("gives the manifest and the programs the same classes", () => {
  expect(source("../src/widgets/Program.cs")).toContain(`Guid("${WIDGETS_CLASS_ID}")`);
  expect(source("../src/reminders/Program.cs")).toContain(`Guid("${TASK_CLASS_ID}")`);
});

it("lists Microsoft's library in Lizenzen at the version it ships", () => {
  const { packages } = JSON.parse(source("../../mobile/assets/licenses.json"));
  const { name, version } = WIDGETS_LIBRARY;
  expect(packages).toContainEqual(expect.objectContaining({ name, version, windows: true }));
});
