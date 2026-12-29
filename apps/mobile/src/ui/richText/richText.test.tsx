import { describe, expect, it, vi } from "vitest";
vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { parseRichText, type Formula, type RichPart } from "@studium-autopilot/core";
import { renderUi } from "../testing/renderUi";
import { centredOn, heightOf, nodeBox, rowBox } from "./formulaBox";
import { RichText } from "./RichText";
import { breakable, richUnits } from "./richUnits";

const parts = (text: string): readonly RichPart[] => {
  const [line] = parseRichText(text);
  return line?.kind === "line" ? line.parts : [];
};
const formula = (source: string): Formula => {
  const [part] = parts(`$${source}$`);
  return part?.kind === "formula" ? part.formula : [];
};
const style = { size: 20, display: true };

describe("a formula's boxes", () => {
  it("grow with what they hold: a fraction, a root of it, brackets round it", () => {
    const heights = ["x", "\\frac{a}{b}", "\\sqrt{\\frac{a}{b}}"].map((s) => heightOf(rowBox(formula(s), style)));
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    const inner = rowBox(formula("\\frac{a}{b}"), style);
    const fence = nodeBox(formula("\\left(\\frac{a}{b}\\right)")[0]!, style);
    expect(fence.up).toBeGreaterThanOrEqual(inner.up - 1e-9);
    expect(fence.down).toBeGreaterThanOrEqual(inner.down - 1e-9);
  });

  it("set a sum's bounds over it on its own line and beside it in a sentence", () => {
    const sum = formula("\\sum_{i=1}^{n}");
    const own = rowBox(sum, style);
    const beside = rowBox(sum, { ...style, display: false });
    expect(own.up - rowBox(formula("\\sum"), style).up).toBeGreaterThan(8);
    expect(heightOf(beside)).toBeLessThan(heightOf(own));
  });

  it("put one space after a relation, also where the line may break there", () => {
    const whole = rowBox(formula("a = b"), style).width;
    const pieces = breakable(formula("a = b")).reduce((sum, piece) => sum + rowBox(piece, style).width, 0);
    expect(pieces).toBeCloseTo(whole);
  });

  it("add no space of their own beside a written one where the line may break", () => {
    for (const source of ["a =\\quad b", "a = b", "a + = b", "a \\quad = b"]) {
      const pieces = breakable(formula(source)).reduce((sum, piece) => sum + rowBox(piece, style).width, 0);
      expect(pieces, source).toBeCloseTo(rowBox(formula(source), style).width);
    }
    expect(breakable(formula("a =\\quad b"))).toHaveLength(2);
  });

  it("keep a slanted f off the bracket after it", () => {
    const wide = (source: string) => rowBox(formula(source), style).width;
    expect(wide("f(x)")).toBeGreaterThan(wide("g(x)"));
    expect(wide("a_f(x)")).toBeGreaterThan(wide("a_g(x)"));
  });

  it("keep a prime or an exponent off a slanted f", () => {
    const wide = (source: string) => rowBox(formula(source), style).width;
    expect(wide("f'")).toBeGreaterThan(wide("g'"));
    expect(wide("f^2")).toBeGreaterThan(wide("g^2"));
  });

  it("fill a gap's height with each of its pieces, so its mark has no steps", () => {
    const whole = formula("\\frac{1}{n} - x");
    const heights = breakable(whole).map((piece) => {
      const box = rowBox(piece, style);
      const { paddingTop, paddingBottom } = centredOn(7, box, rowBox(whole, style));
      return paddingTop + heightOf(box) + paddingBottom;
    });
    expect(heights).toHaveLength(2);
    expect(heights[1]).toBeCloseTo(heights[0]!);
  });

  it("make room for a root's index taller than the root", () => {
    const plain = rowBox(formula("\\sqrt{x}"), style);
    const tall = rowBox(formula("\\sqrt[\\frac{a}{\\frac{b}{c}}]{x}"), style);
    expect(heightOf(rowBox(formula("\\sqrt[3]{x}"), style)) - heightOf(plain)).toBeLessThan(1);
    expect(tall.up).toBeGreaterThan(plain.up);
    expect(tall.down).toBeCloseTo(plain.down);
  });

  it("count a table's columns by their widest cell, whichever row it is in", () => {
    const wide = (source: string) => rowBox(formula(`\\begin{matrix} ${source} \\end{matrix}`), style).width;
    expect(wide("aaaa & b \\\\ a & bbbb")).toBeCloseTo(wide("aaaa & bbbb"));
  });

  it("centre on one line whatever their height", () => {
    for (const source of ["x", "\\frac{a}{b}", "x_{i}", "\\sum_{i}^{n}"]) {
      const items = formula(source);
      const { paddingTop, paddingBottom } = centredOn(7, rowBox(items, style));
      const { up, down } = rowBox(items, style);
      expect(paddingTop + up - 7).toBeCloseTo(paddingBottom + down + 7);
      expect(Math.min(paddingTop, paddingBottom)).toBeCloseTo(0);
    }
  });
});

describe("where a line may break", () => {
  const words = (text: string) =>
    richUnits(parts(text)).map(
      (u) => u.parts.map((p) => (p.kind === "text" ? p.text : "#")).join("") + (u.space ? " " : ""),
    );

  it("keeps what stands together: brackets, commas, endings", () => {
    expect(words("Der ($n$)-te Wert $x$, dann $y$.")).toEqual(["Der ", "(#)-te ", "Wert ", "#, ", "dann ", "#."]);
  });

  it("holds together what a non-breaking space joins, and keeps the wide spaces of code", () => {
    expect(words("10\u00a0kg für $x$")).toEqual(["10\u00a0kg ", "für ", "#"]);
    expect(words('`s == "  "` für $x$')).toEqual(["s ", "== ", '"  " ', "für ", "#"]);
  });

  it("breaks a formula after its relations and signs only", () => {
    expect(breakable(formula("a = b + c"))).toHaveLength(3);
    expect(breakable(formula("-x"))).toHaveLength(1);
    expect(words("Es gilt $a = b$, immer")).toEqual(["Es ", "gilt ", "#", "#, ", "immer"]);
  });
});

describe("RichText", () => {
  it("leaves text without a formula one text, as it was", () => {
    const tree = renderUi(<RichText lines={parseRichText("Soll an Haben\n**fett**")} />);
    expect(tree.findAllByType("Text").filter((t) => t.children.length)).toHaveLength(2);
    expect(tree.text()).toBe("Soll an Haben fett");
  });

  it("says a formula in words and draws no text of its source", () => {
    const tree = renderUi(<RichText lines={parseRichText("Es gilt $\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i$")} />);
    expect(tree.findByLabel("Es gilt x̄ = 1/n ∑ᵢ₌₁ⁿ xᵢ")).toBeTruthy();
    expect(tree.text()).not.toContain("\\");
  });

  it("scrolls only a formula too wide for the page", () => {
    const scrolls = (text: string) =>
      renderUi(<RichText lines={parseRichText(text)} />, { width: 320 }).findAllByType("ScrollView").length;
    expect(scrolls("$a = b$")).toBe(0);
    expect(scrolls(`$\\frac{${"a + ".repeat(30)}b}{c}$`)).toBe(1);
    // The formula alone fits, the word it is tied to doesn't fit beside it.
    const tied = "\\frac{aaaaaaaaaaaaaaaaaaaa}{c}";
    expect(scrolls(`$${tied}$`)).toBe(0);
    expect(scrolls(`$${tied}$-${"Verteilungsfunktion".repeat(2)}`)).toBe(1);
  });

  it("lets every word beside a formula be selected", () => {
    const tree = renderUi(<RichText selectable lines={parseRichText("Es gilt $x$ immer")} />);
    const words = tree.findAllByType("Text").filter((t) => /gilt|immer/.test(t.children.join("")));
    expect(words.length).toBeGreaterThan(0);
    expect(words.every((t) => t.props.selectable)).toBe(true);
  });
});
