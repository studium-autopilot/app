import { parseClozeText, parseRichText } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Card, RichText, SPACE } from "../../ui";

/** What courses and assistants write, from the shortest to the widest, and what must stay as it was typed. */
const SAMPLES: readonly [label: string, text: string][] = [
  [
    "Im Satz",
    "Der Mittelwert $\\bar{x}$ von $x_1, \\dots, x_n$ und die Varianz $s^2$ hängen am $n$-ten Wert ($n \\geq 2$).",
  ],
  ["Mittelwert", "$$\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i$$"],
  ["Stichprobenvarianz", "$$s^2 = \\frac{1}{n-1} \\sum_{i=1}^{n} \\left( x_i - \\bar{x} \\right)^2$$"],
  [
    "Normalverteilung",
    "$$f(x) = \\frac{1}{\\sigma \\sqrt{2\\pi}} \\, e^{-\\frac{1}{2} \\left( \\frac{x-\\mu}{\\sigma} \\right)^2}$$",
  ],
  ["Lagrange", "$$\\max_{x_1, x_2} u(x_1, x_2) \\quad \\text{u. d. N.} \\quad p_1 x_1 + p_2 x_2 \\leq m$$"],
  ["Matrix", "$$A^{-1} = \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}$$"],
  ["Fälle", "$$|x| = \\begin{cases} x & \\text{falls } x \\geq 0 \\\\ -x & \\text{sonst} \\end{cases}$$"],
  ["Umformung", "$$\\begin{aligned} (a+b)^2 &= (a+b)(a+b) \\\\ &= a^2 + 2ab + b^2 \\end{aligned}$$"],
  [
    "Grenzwert, Integral",
    "$$\\lim_{n \\to \\infty} \\left( 1 + \\frac{1}{n} \\right)^n = e, \\qquad \\int_0^1 x^2 \\, dx = \\frac{1}{3}$$",
  ],
  [
    "Wurzeln, Binomial",
    "$$\\sqrt[3]{\\frac{a}{b}} + \\sqrt{x} = \\binom{n}{k} \\cdot \\hat{\\beta}_1 \\vec{v} \\, \\tilde{X}$$",
  ],
  ["Hervorhebung", "**Fett**, *kursiv*, `code` und ein Preis von 5 $ bis 10 $."],
  ["Nicht lesbar", "$\\frac{1}{$ bleibt, wie es da steht, \\unbekannt auch."],
];
const GAP =
  "Die Varianz ist {{c1::$\\frac{1}{n}\\sum (x_i-\\bar{x})^2$}}, der Mittelwert $\\frac{{{c2::\\sum x_i::Summe}}}{n}$.";

export function FormulaSection() {
  return (
    <View style={styles.stack}>
      {SAMPLES.map(([label, text]) => (
        <Card key={label} label={label}>
          <RichText
            lines={parseRichText(text)}
            variant={text.startsWith("$$") ? "section" : "body"}
            center={text.startsWith("$$")}
          />
        </Card>
      ))}
      <Card label="Lücken">
        {[1, 2].map((active) => (
          <View key={active} style={styles.stack}>
            <RichText lines={parseClozeText(GAP, active, (hint) => `[${hint ?? "…"}]`)} />
            <RichText lines={parseClozeText(GAP, active, null)} />
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: SPACE.m } });
