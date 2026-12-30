import { describe, expect, it } from "vitest";
import { systemClock } from "../time/berlin";
import { parseClozeText, parseRichText } from "./parse";
import { parseFormula } from "./parseFormula";
import { plainFormula, plainLines, plainRichText } from "./plain";
import { formulaSpans } from "./spans";

const spans = (text: string) => formulaSpans(text).map((s) => s.source);
const plain = (source: string) => {
  const formula = parseFormula(source);
  return formula && plainFormula(formula);
};

describe("where formulas stand", () => {
  it("reads every usual way to write one", () => {
    expect(spans("Es gilt $x^2$ und \\(y\\), also $$a = b$$ und \\[c\\], alt [$]d[/$] und [latex]e[/latex].")).toEqual([
      "x^2",
      "y",
      "a = b",
      "c",
      "d",
      "e",
    ]);
    expect(spans("Die $x$-Achse, ($n$) und $p$.")).toEqual(["x", "n", "p"]);
  });

  it("leaves dollars alone that are money", () => {
    for (const text of [
      "Preis in $ :: 5 $",
      "Kostet 5 $ oder 10 $?",
      "5$/Stück und 10$/Stück",
      "US$5 und US$10",
      "$5 und $10",
      "\\$x\\$",
      "nur ein $",
    ])
      expect(spans(text), text).toEqual([]);
  });

  it("leaves a dollar inside code alone, and reads a formula right after it", () => {
    expect(spans("`$x$` und $y$")).toEqual(["y"]);
    expect(spans("`$` kostet, $n$")).toEqual(["n"]);
    expect(spans("ein ` allein, $n$")).toEqual(["n"]);
    expect(parseRichText("`a $x$ b`")).toMatchObject([{ parts: [{ text: "a $x$ b", code: true }] }]);
  });

  it("reads the formulas after, and between, dollars that are money", () => {
    expect(spans("Preis 5 $ und \\(x\\)")).toEqual(["x"]);
    expect(spans("Von 5 $ mit \\(x\\) auf 10 $")).toEqual(["x"]);
    expect(spans("Für 5 $ oder [$]y[/$]")).toEqual(["y"]);
  });

  it("takes linear time on text full of openings", () => {
    const started = systemClock.now();
    for (const piece of ["$a ", "5 $ ", "\\(a ", "\\[", "[latex]", "$$", "{{c1:: $x", "**a ", "`a ", "*a "])
      parseRichText(piece.repeat(20_000));
    expect(systemClock.now() - started).toBeLessThan(2_000);
  });
});

describe("formulas", () => {
  it("reads what courses write", () => {
    expect(plain("\\frac{1}{n}\\sum_{i=1}^{n} x_i")).toBe("1/n ∑ᵢ₌₁ⁿ xᵢ");
    expect(plain("\\bar{x} = \\frac{x_1 + x_2}{2}")).toBe("x̄ = (x₁ + x₂)/2");
    expect(plain("\\sigma^2 = E[(X-\\mu)^2]")).toBe("σ² = E[(X − μ)²]");
    expect(plain("\\lim_{n \\to \\infty} \\left(1 + \\frac{1}{n}\\right)^n = e")).toBe("lim_(n → ∞) (1 + 1/n)ⁿ = e");
    expect(plain("\\max_{x} u(x) \\text{ u. d. N. } p x \\le m")).toBe("maxₓ u(x) u. d. N. px ≤ m");
    expect(plain("\\sqrt[3]{8} = 2, \\quad \\sqrt{a^2+b^2}")).toBe("³√8 = 2, √(a² + b²)");
    expect(plain("X \\sim \\mathcal{N}(0, 1), x \\in \\mathbb{R}")).toBe("X ∼ 𝒩(0, 1), x ∈ ℝ");
    expect(plain("\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}")).toBe("(1, 2; 3, 4)");
    expect(plain("a \\not= b")).toBe("a ≠ b");
    expect(plain("a \\not{=} b")).toBe("a ≠ b");
    expect(plain("12\\,\\%")).toBe("12%");
  });

  it("takes one digit where braces are left out, and a script the whole number", () => {
    expect(plain("\\frac12")).toBe("1/2");
    expect(plain("\\frac123")).toBe("1/2 3");
    expect(plain("\\sqrt2x")).toBe("√2x");
    expect(plain("x^10")).toBe("x¹⁰");
  });

  it("brackets what a bar or a root held together", () => {
    expect(plain("\\frac{1}{2x}")).toBe("1/(2x)");
    expect(plain("\\frac{2x}{3}")).toBe("2x/3");
    expect(plain("\\frac{1}{2}x")).toBe("1/2 x");
    expect(plain("\\sqrt{ab}")).toBe("√(ab)");
    expect(plain("\\frac{a}{b_1}")).toBe("a/b₁");
    expect(plain("\\frac{1}{(a+b)}")).toBe("1/(a + b)");
    expect(plain("\\frac{1}{(a)(b)}")).toBe("1/((a)(b))");
    expect(plain("\\frac{1}{12}")).toBe("1/12");
  });

  it("keeps a mark over several characters", () => {
    expect(plain("\\overline{A\\cup B}")).toBe("(A ∪ B)\u0304");
    expect(plain("\\vec{AB}")).toBe("(AB)\u20d7");
    expect(plain("\\overline{A\\cup B}")).not.toBe(plain("A\\cup B"));
  });

  it("tells a sign from a difference", () => {
    expect(plain("-x = a - b")).toBe("−x = a − b");
    expect(plain("(-1) \\cdot -2")).toBe("(−1) · −2");
  });

  it("puts a sum's bounds over and under it, an integral's beside it", () => {
    expect(parseFormula("\\sum_{i}^{n}")?.[0]).toMatchObject({ kind: "script", limits: true });
    expect(parseFormula("\\max_x")?.[0]).toMatchObject({ kind: "script", limits: true });
    expect(parseFormula("\\int_0^1")?.[0]).toMatchObject({ kind: "script", limits: false });
    expect(parseFormula("x_i^2")?.[0]).toMatchObject({ kind: "script", limits: false });
  });

  it("sets letters in another style wherever they stand, and leaves an exponent's number a number", () => {
    expect(plain("\\mathbb{R^n}")).toBe("ℝⁿ");
    expect(plain("\\mathbb{R^{n+1}}")).toBe("ℝⁿ⁺¹");
    expect(plain("\\mathbb{1}_A")).toBe(plain("𝟙_A"));
    expect(plain("\\mathcal{\\frac{L}{x_F}}")).toBe("ℒ/x_ℱ");
    expect(parseFormula("\\mathbf{v_i}")).toMatchObject([
      { items: [{ base: [{ text: "v", face: "bold" }], below: [{ text: "i", face: "bold" }] }] },
    ]);
  });

  it("takes no name for a sign that only JavaScript knows", () => {
    expect(plain("\\not{\\operatorname{constructor}}")).toBe("constructor\u0338");
    expect(plain("\\mathbb{\\operatorname{constructor}}")).toBe("constructor");
    expect(parseFormula("\\begin{constructor}x\\end{constructor}")).toBeNull();
  });

  it("keeps a written space in a script", () => {
    expect(plain("x^{\\text{ab}}")).toBe("xᵃᵇ");
    expect(plain("x^{\\text{a b}}")).toBe("x^(a b)");
    expect(plain("x_{i\\ j}")).toBe("x_(i j)");
    expect(plain("\\sum_{i = 1}^{\\text{ n }}")).toBe("∑ᵢ₌₁ⁿ");
  });

  it("keeps an unknown command readable and lines of an equation together", () => {
    expect(plain("\\foo + 1")).toBe("\\foo + 1");
    expect(parseFormula("a &= b \\\\ &= c")).toMatchObject([
      {
        kind: "table",
        align: "equation",
        rows: [
          [[{}], [{}, {}]],
          [[], [{}, {}]],
        ],
      },
    ]);
  });

  it("refuses what doesn't close, however deep or long", () => {
    for (const source of [
      "\\frac{1}{",
      "{a",
      "a}",
      "\\left( a",
      "\\begin{pmatrix} 1",
      "\\begin{nope}\\end{nope}",
      "x^",
      "a & \\end{x}",
      "x_1_2",
      "\\not{a=b}",
    ])
      expect(parseFormula(source), source).toBeNull();
    expect(parseFormula("{".repeat(3000) + "}".repeat(500))).toBeNull();
    expect(parseFormula(`${"{".repeat(1500)}x${"}".repeat(1500)}`)).toBeNull();
    expect(parseFormula("\\frac".repeat(700))).toBeNull();
    expect(parseFormula(`${"\\sqrt".repeat(700)}x`)).toBeNull();
    expect(parseFormula(`${"\\sqrt".repeat(5)}x`)).not.toBeNull();
    expect(parseFormula("x".repeat(5000))).toBeNull();
  });
});

describe("a formula's tables", () => {
  const sparse = (n: number) => `\\begin{matrix}x${"&".repeat(n)}${"\\\\x".repeat(n)}\\end{matrix}`;

  it("draws no table of thousands of empty cells: its source stays", () => {
    expect(parseFormula(sparse(10))).not.toBeNull();
    expect(parseFormula(sparse(600))).toBeNull();
    expect(plainRichText(`$${sparse(600)}$`)).toBe(`$${sparse(600)}$`);
    // Several small ones add up.
    expect(parseFormula(sparse(10).repeat(5))).toBeNull();
  });

  it("draws up to 400 cells, in an environment and without one", () => {
    const grid = (rows: number, columns: number) =>
      Array.from({ length: rows }, () => Array.from({ length: columns }, () => "x").join("&")).join("\\\\");
    const drawn = (source: string) =>
      [source, `\\begin{matrix}${source}\\end{matrix}`].map((s) => parseFormula(s) !== null);
    expect(drawn(grid(19, 21))).toEqual([true, true]);
    expect(drawn(grid(20, 20))).toEqual([true, true]);
    expect(drawn(grid(1, 401))).toEqual([false, false]);
  });
});

describe("card text", () => {
  it("keeps plain text, lines and stray marks as they are", () => {
    for (const text of [
      "Soll an Haben",
      "a\nb",
      "a * b * c",
      "f'(x*) = 0 und f''(x*) < 0",
      "2*3*4",
      "Fußnote*",
      "snake_case_name",
      "C:\\Temp",
    ])
      expect(plainRichText(text), text).toBe(text);
    expect(parseRichText("")).toEqual([{ kind: "line", parts: [] }]);
    expect(parseRichText("a\n\nb")).toHaveLength(3);
  });

  it("reads emphasis and a formula in one line", () => {
    expect(parseRichText("**Median**: *mittlerer* Wert `x` in $n$")).toMatchObject([
      {
        kind: "line",
        parts: [
          { text: "Median", bold: true },
          { text: ": ", bold: false },
          { text: "mittlerer", italic: true },
          { text: " Wert " },
          { text: "x", code: true },
          { text: " in " },
          { kind: "formula", source: "n" },
        ],
      },
    ]);
  });

  it("sets a display formula on its own line and leaves an unreadable one as typed", () => {
    expect(parseRichText("Es gilt\n$$a = b$$\nimmer").map((line) => line.kind)).toEqual(["line", "display", "line"]);
    expect(plainRichText("Es gilt $\\frac{1}{$ hier")).toBe("Es gilt $\\frac{1}{$ hier");
    expect(plainRichText("**Satz** $\\frac{**a**}{$ hier")).toBe("Satz $\\frac{**a**}{$ hier");
  });

  it("reads bold with italics and stars in it, line by line", () => {
    expect(parseRichText("**a *b* c** d")).toMatchObject([
      {
        parts: [
          { text: "a ", bold: true },
          { text: "b", bold: true, italic: true },
          { text: " c", bold: true },
          { text: " d" },
        ],
      },
    ]);
    expect(plainRichText("**offen\n**fett**")).toBe("**offen\nfett");
    expect(plainRichText("2 ** 3 und **x**")).toBe("2 ** 3 und x");
  });
});

describe("emphasis round a formula or a gap", () => {
  it("is read over the whole line", () => {
    expect(parseRichText("**Text $x$ danach** und *$n$ Stück*")).toMatchObject([
      {
        parts: [
          { text: "Text ", bold: true },
          { kind: "formula", source: "x" },
          { text: " danach", bold: true },
          { text: " und ", bold: false },
          { kind: "formula", source: "n" },
          { text: " Stück", italic: true },
        ],
      },
    ]);
    expect(parseClozeText("**Der {{c1::Median}} teilt**", 1, null)).toMatchObject([
      {
        parts: [
          { text: "Der ", bold: true, gap: null },
          { text: "Median", bold: true, gap: "answer" },
          { text: " teilt", bold: true, gap: null },
        ],
      },
    ]);
  });

  it("leaves a star between formulas a sign, and an unreadable formula in bold as typed", () => {
    expect(plainRichText("$a$*$b$*$c$")).toBe("a*b*c");
    expect(plainRichText("**Satz $\\frac{**a**}{$ hier**")).toBe("Satz $\\frac{**a**}{$ hier");
  });
});

describe("cloze text", () => {
  const shown = (text: string, active: number) => plainLines(parseClozeText(text, active, null));
  const hidden = (text: string, active: number) =>
    plainLines(parseClozeText(text, active, (hint) => `[${hint ?? "…"}]`));

  it("hides only the active gap, inside a formula too", () => {
    const text = "Der Mittelwert ist $\\frac{{{c1::\\sum x_i}}}{{{c2::n::Anzahl}}}$.";
    expect(shown(text, 1)).toBe("Der Mittelwert ist ∑ xᵢ/n.".replace("∑ xᵢ/n", "(∑ xᵢ)/n"));
    expect(hidden(text, 1)).toBe("Der Mittelwert ist […]/n.");
    expect(hidden(text, 2)).toBe("Der Mittelwert ist (∑ xᵢ)/[Anzahl].");
  });

  it("keeps a gap in a formula's words a gap", () => {
    const text = "$x\\text{ ist {{c1::gut}} so}$";
    const gap = (lines: ReturnType<typeof parseClozeText>) => {
      const part = lines[0]?.kind === "line" ? lines[0].parts[0] : undefined;
      const words = part?.kind === "formula" ? part.formula[1] : undefined;
      return words?.kind === "group" ? words.items[1] : undefined;
    };
    expect(gap(parseClozeText(text, 1, null))).toMatchObject({ kind: "gap", hidden: false, items: [{ text: "gut" }] });
    expect(gap(parseClozeText(text, 1, () => "[…]"))).toMatchObject({ kind: "gap", hidden: true });
    expect([shown(text, 1), hidden(text, 1)]).toEqual(["x ist gut so", "x ist […] so"]);
    expect(plainRichText("$x\\text{ ist gut so}$")).toBe("x ist gut so");
  });

  it("keeps a gap in a function's name a gap, and the name a function", () => {
    const text = "$2\\operatorname{arc{{c1::sin}}}(x)$";
    const name = (lines: ReturnType<typeof parseClozeText>) => {
      const part = lines[0]?.kind === "line" ? lines[0].parts[0] : undefined;
      return part?.kind === "formula" ? part.formula[1] : undefined;
    };
    expect(name(parseClozeText(text, 1, null))).toMatchObject({
      role: "op",
      items: [{ text: "arc" }, { kind: "gap", hidden: false, items: [{ text: "sin" }] }],
    });
    expect(name(parseClozeText(text, 1, () => "[…]"))).toMatchObject({ items: [{}, { kind: "gap", hidden: true }] });
    expect([shown(text, 1), hidden(text, 1)]).toEqual(["2 arcsin(x)", "2 arc[…](x)"]);
    expect(plainRichText("$2\\operatorname{arcsin}(x)$")).toBe("2 arcsin(x)");
  });

  it("sets a shown gap's letters in the style round it", () => {
    expect(shown("$\\mathbb{{{c1::R}}}$", 1)).toBe("ℝ");
    expect(hidden("$\\mathbb{{{c1::R}}}$", 1)).toBe("[…]");
  });

  it("marks a gap that holds a formula", () => {
    const [line] = parseClozeText("Es gilt {{c1::$a = b$}} immer", 1, null);
    expect(line).toMatchObject({ parts: [{ gap: null }, { kind: "formula", gap: "answer" }, { gap: null }] });
  });
});
