import { expect, it } from "vitest";
import { lookOf, themeFor } from "../../../../ui/tokens";
import { worldInk } from "./ink";
import { ownPaints } from "./ownPaints";
import { worldPaints } from "./paints";
import { skiaInNode } from "./skiaInNode";

/** Everything in there that drawing changes, by where it lies: what has a setter or takes points. */
function tools(of: unknown, at = "paints"): [string, object][] {
  if (typeof of !== "object" || of === null) return [];
  if ("setAlphaf" in of || "addPoly" in of) return [[at, of]];
  if (!Array.isArray(of) && Object.getPrototypeOf(of) !== Object.prototype) return [];
  return Object.entries(of).flatMap(([key, value]) => tools(value, `${at}.${key}`));
}

it("gives another thread its own of everything that drawing changes", async () => {
  const api = await skiaInNode();
  const at = { width: 390, height: 844, density: 1, ms: Date.UTC(2026, 10, 11, 9), month: 11, minute: 600 };
  const paints = worldPaints(
    api,
    worldInk(themeFor(lookOf("light", "obsidian"))),
    (_face, size) => api.Font(undefined, size),
    at,
  );
  const shared = new Map(tools(paints));
  const own = tools(ownPaints(paints, api));

  expect([...shared.keys()]).toContain("paints.pen");
  expect(own.map(([name]) => name)).toEqual([...shared.keys()]);
  expect(own.filter(([name, tool]) => shared.get(name) === tool).map(([name]) => name)).toEqual([]);
});
