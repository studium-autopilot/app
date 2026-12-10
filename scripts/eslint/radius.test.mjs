import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);
const rule = "studium/radius-token";

/** The rule's findings for `code` as the text of an app file (`file` must be one the project knows). */
async function findings(code, file = "apps/mobile/src/ui/Card.tsx") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === rule).map((m) => m.line);
}

const IMPORTS = 'import { concentric, enclosing, RADIUS, SYSTEM_RADIUS } from "./radius";\n';

describe("studium/radius-token", () => {
  // A computed lookup was checked by its key alone, so the numbers in the table it looked up passed.
  it("fails on a number in a table a radius is looked up in", async () => {
    expect(await findings("export const s = (i: number) => ({ borderRadius: [12, 16][i] });")).toEqual([1, 1]);
    expect(await findings("const SIZES = [12, 16];\nexport const s = (i: number) => ({ borderRadius: SIZES[i] });")).not.toEqual([]);
    expect(await findings(`${IMPORTS}export const s = (k: "card") => ({ borderRadius: RADIUS[k] });`)).toEqual([]);
  });

  it("fails on the past mistakes: a hand-typed radius and arithmetic on a token", async () => {
    expect(await findings("export const s = { box: { borderRadius: 5 } };")).toEqual([1]);
    expect(await findings(`${IMPORTS}export const s = { track: { borderRadius: RADIUS.control + 1 } };`)).toEqual([2]);
    expect(await findings(`${IMPORTS}export const s = { card: { borderRadius: RADIUS.card + 4 } };`)).toEqual([2]);
  });

  it("fails on a number in every place a radius is written: per corner, SwiftUI's cornerRadius, a radius prop, a call, a branch", async () => {
    const bad = [
      "export const s = { pin: { borderTopLeftRadius: 9 } };",
      "export const s = { cornerRadius: 12 };",
      "export const a = <View cornerRadius={3} />;",
      "export const a = <View radius={8} />;",
      "export const s = (cell: number) => ({ borderRadius: Math.min(4, cell / 4) });",
      "export const s = (b: number) => ({ borderRadius: (b + 4) / 2 });",
      "export const s = (on: boolean) => ({ borderRadius: on ? 4 : 0 });",
      `${IMPORTS}export const s = { borderRadius: RADIUS.card / 2 };`,
      `${IMPORTS}export const s = { borderRadius: concentric(RADIUS.card, 2) };`,
    ];
    for (const code of bad) expect(await findings(code), code).not.toEqual([]);
  });

  it("fails on expo-ui's radius modifiers, an assignment, a constant, a local helper and a share that is no share", async () => {
    const bad = [
      'import { cornerRadius } from "@expo/ui/swift-ui/modifiers";\nexport const m = [cornerRadius(7)];',
      'import { clipShape } from "@expo/ui/swift-ui/modifiers";\nexport const m = [clipShape("roundedRectangle", 12)];',
      'import { mask } from "@expo/ui/swift-ui/modifiers";\nexport const m = [mask("roundedRectangle", 6)];',
      'import { buttonBorderShape } from "@expo/ui/swift-ui/modifiers";\nexport const m = [buttonBorderShape("roundedRectangle", 9)];',
      "export const set = (st: { borderRadius?: number }) => {\n  st.borderRadius = 7;\n};",
      "const R = 7;\nexport const s = { borderRadius: R };",
      "const rounded = (r: number) => ({ borderRadius: r });\nexport const s = rounded(7);",
      "function rounded(r: number) {\n  return { borderRadius: r };\n}\nexport const s = rounded(7);",
      "const rounded = (r = 7) => ({ borderRadius: r });\nexport const s = rounded();",
      "export const s = (scale: number) => ({ borderRadius: scale * 7 });",
      "export const s = (size: number) => ({ borderRadius: size / 0.5 });",
    ];
    for (const code of bad) expect(await findings(code), code).not.toEqual([]);
  });

  it("passes tokens, the concentric helpers, a share of a size, 0 and other properties", async () => {
    const ok = [
      `${IMPORTS}export const s = { a: { borderRadius: RADIUS.card }, b: { borderRadius: RADIUS.pill } };`,
      `${IMPORTS}const PAD = 8;\nexport const s = { borderRadius: concentric(SYSTEM_RADIUS.popover, PAD), x: enclosing(RADIUS.mark, PAD) };`,
      "export const s = (size: number, side: number) => [{ borderRadius: size / 2 }, { borderRadius: side * 0.3 }];",
      `${IMPORTS}export const s = (cell: number) => ({ borderRadius: Math.min(RADIUS.chip, cell / 4) });`,
      "export const s = { borderRadius: 0, padding: 4, borderWidth: 2, gap: 12 };",
      `${IMPORTS}export const a = <View cornerRadius={RADIUS.cell} />;`,
      `${IMPORTS}const R = RADIUS.box;\nconst rounded = (r: number) => ({ borderRadius: r });\nexport const s = [{ borderRadius: R }, rounded(RADIUS.card)];`,
      "const DOT = 7;\nexport const s = { borderRadius: DOT / 2 };",
      `${IMPORTS}export const s = (on: boolean, width: number) => ({ borderRadius: on ? RADIUS.chip : Math.max(width, RADIUS.mark) });`,
      'import { clipShape } from "@expo/ui/swift-ui/modifiers";\nexport const m = [clipShape("circle")];',
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });

  it("lets the token file hold the numbers", async () => {
    expect(await findings("export const RADIUS = { card: 10, pill: 999 };", "apps/mobile/src/ui/radius.ts")).toEqual([]);
  });
});
