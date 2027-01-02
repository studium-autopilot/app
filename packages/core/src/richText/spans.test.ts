import { describe, expect, it } from "vitest";
import { systemClock } from "../time/berlin";
import { parseRichText } from "./parse";
import { plainRichText } from "./plain";
import { formulaSpans } from "./spans";

const spans = (text: string) => formulaSpans(text).map((s) => s.source);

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

  it("leaves shell variables and regular expressions alone that stand there without code marks", () => {
    for (const code of ["cd $HOME/$USER", "PATH=$PATH:$HOME", "\\[a-z\\]+", "\\[0-9\\]*", "\\[ab\\]{2}"])
      expect(plainRichText(code), code).toBe(code);
    expect(plainRichText("$n$te Wurzel, $a/b$ und \\[x^2\\]")).toBe("nte Wurzel, a/b und\nx²");
    expect(plainRichText("*\\[x^2\\]*")).toContain("x²");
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
