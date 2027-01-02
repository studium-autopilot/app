import { expect, it } from "vitest";
import { ROOT_FILES } from "./storeExtensions.mjs";
import { packRootFiles } from "./storeRoot.mjs";

it("adds the root's files to electron-builder's own list", async () => {
  const target = { computeUserAssets: async (name) => ({ userAssets: [name], mappings: ["own"], allAssets: [] }) };
  packRootFiles("desktop", target);
  const { userAssets, mappings } = await target.computeUserAssets("tile.png");
  expect(userAssets).toEqual(["tile.png"]);
  expect(mappings).toHaveLength(1 + ROOT_FILES.length);
  expect(mappings[1]).toMatch(/Microsoft\.Windows\.Widgets\.winmd" "Microsoft\.Windows\.Widgets\.winmd"$/);
});

it("finds the list in the electron-builder this repo has", async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
  const { default: target } = require("app-builder-lib/out/targets/AppxTarget.js");
  expect(target.computeUserAssets).toBeTypeOf("function");
});
