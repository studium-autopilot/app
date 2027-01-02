/**
 * LaTeX commands that are one character, by what they are in a formula. The set follows what bachelor's courses and assistants
 * write.
 */
import type { AccentMark, SymbolRole } from "./types";

const table = (role: SymbolRole, pairs: string): [string, { text: string; role: SymbolRole }][] =>
  pairs
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const at = pair.indexOf(":");
      return [pair.slice(0, at), { text: pair.slice(at + 1), role }];
    });

/** Commands drawn as one upright or italic character; Greek small letters are italic (`GREEK`). */
export const SYMBOLS: ReadonlyMap<string, { text: string; role: SymbolRole }> = new Map([
  ...table(
    "ord",
    `infty:∞ partial:∂ nabla:∇ emptyset:∅ varnothing:∅ forall:∀ exists:∃ nexists:∄ neg:¬ lnot:¬ prime:′ hbar:ℏ ell:ℓ Re:ℜ Im:ℑ aleph:ℵ
     angle:∠ triangle:△ square:□ checkmark:✓ dagger:† degree:° ldots:… dots:… cdots:⋯ vdots:⋮ ddots:⋱ dotsc:… dotsb:⋯ top:⊤ bot:⊥
     euro:€ pounds:£ S:§ imath:ı jmath:ȷ backslash:\\ Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω`,
  ),
  ...table(
    "bin",
    `cdot:· times:× div:÷ pm:± mp:∓ ast:∗ star:⋆ circ:∘ bullet:• oplus:⊕ ominus:⊖ otimes:⊗ cap:∩ cup:∪ setminus:∖ wedge:∧ land:∧
     vee:∨ lor:∨ sqcap:⊓ sqcup:⊔ bmod:mod`,
  ),
  ...table(
    "rel",
    `leq:≤ le:≤ leqslant:≤ geq:≥ ge:≥ geqslant:≥ neq:≠ ne:≠ approx:≈ equiv:≡ sim:∼ simeq:≃ cong:≅ propto:∝ ll:≪ gg:≫ in:∈ notin:∉ ni:∋
     subset:⊂ subseteq:⊆ subsetneq:⊊ supset:⊃ supseteq:⊇ perp:⊥ parallel:∥ mid:∣ vert:| to:→ rightarrow:→ longrightarrow:⟶
     leftarrow:← gets:← longleftarrow:⟵ leftrightarrow:↔ Rightarrow:⇒ implies:⟹ Longrightarrow:⟹ Leftarrow:⇐ impliedby:⟸
     Leftrightarrow:⇔ iff:⟺ Longleftrightarrow:⟺ mapsto:↦ uparrow:↑ downarrow:↓ nearrow:↗ searrow:↘ hookrightarrow:↪
     succ:≻ succeq:≽ succsim:≿ prec:≺ preceq:≼ precsim:≾ models:⊨ vdash:⊢ therefore:∴ because:∵ coloneqq:≔ doteq:≐ asymp:≍
     rightharpoonup:⇀ rightleftharpoons:⇌ triangleq:≜`,
  ),
  ...table("open", "langle:⟨ lfloor:⌊ lceil:⌈ lbrace:{ lbrack:[ lvert:| lVert:‖"),
  ...table("close", "rangle:⟩ rfloor:⌋ rceil:⌉ rbrace:} rbrack:] rvert:| rVert:‖"),
  ...table("punct", "colon::"),
]);

export const GREEK: ReadonlyMap<string, string> = new Map(
  table(
    "ord",
    `alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ
     omicron:ο pi:π varpi:ϖ rho:ρ varrho:ϱ sigma:σ varsigma:ς tau:τ upsilon:υ phi:ϕ varphi:φ chi:χ psi:ψ omega:ω`,
  ).map(([name, { text }]) => [name, text]),
);

/** Big operators; `limits`: their bounds stand over and under them. */
export const BIG_OPERATORS: ReadonlyMap<string, { text: string; limits: boolean }> = new Map([
  ["sum", { text: "∑", limits: true }],
  ["prod", { text: "∏", limits: true }],
  ["coprod", { text: "∐", limits: true }],
  ["bigcup", { text: "⋃", limits: true }],
  ["bigcap", { text: "⋂", limits: true }],
  ["bigvee", { text: "⋁", limits: true }],
  ["bigwedge", { text: "⋀", limits: true }],
  ["int", { text: "∫", limits: false }],
  ["iint", { text: "∬", limits: false }],
  ["iiint", { text: "∭", limits: false }],
  ["oint", { text: "∮", limits: false }],
]);

const words = (list: string) => new Set(list.split(" "));

/** Functions set upright as words. */
export const FUNCTIONS: ReadonlySet<string> = words(
  "sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth ln log lg exp det dim ker deg arg hom gcd Pr",
);
/** The same with their bound under them ("lim n → ∞"). */
export const LIMIT_FUNCTIONS: ReadonlySet<string> = words("lim limsup liminf max min sup inf argmax argmin");

export const ACCENTS: ReadonlyMap<string, AccentMark> = new Map<string, AccentMark>([
  ["bar", "bar"],
  ["overline", "bar"],
  ["hat", "hat"],
  ["widehat", "hat"],
  ["tilde", "tilde"],
  ["widetilde", "tilde"],
  ["vec", "vec"],
  ["overrightarrow", "vec"],
  ["dot", "dot"],
  ["ddot", "ddot"],
  ["underline", "underline"],
]);

/** Spacing commands, in em. */
export const SPACES: ReadonlyMap<string, number> = new Map([
  [",", 0.17],
  ["thinspace", 0.17],
  [":", 0.22],
  [">", 0.22],
  [";", 0.28],
  [" ", 0.28],
  ["!", 0],
  ["enspace", 0.5],
  ["quad", 1],
  ["qquad", 2],
]);

/** Commands that change size or layout only: dropped, what they apply to stays. */
export const IGNORED: ReadonlySet<string> = words(
  "displaystyle textstyle scriptstyle scriptscriptstyle limits nolimits nonumber notag big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr bigm middle hfill hline",
);

const DOUBLE: ReadonlyMap<string, string> = new Map([
  ["C", "ℂ"],
  ["H", "ℍ"],
  ["N", "ℕ"],
  ["P", "ℙ"],
  ["Q", "ℚ"],
  ["R", "ℝ"],
  ["Z", "ℤ"],
  ["E", "𝔼"],
  ["V", "𝕍"],
  ["1", "𝟙"],
]);
const SCRIPT: ReadonlyMap<string, string> = new Map([
  ["B", "ℬ"],
  ["E", "ℰ"],
  ["F", "ℱ"],
  ["H", "ℋ"],
  ["I", "ℐ"],
  ["L", "ℒ"],
  ["M", "ℳ"],
  ["N", "𝒩"],
  ["O", "𝒪"],
  ["P", "𝒫"],
  ["R", "ℛ"],
  ["U", "𝒰"],
]);
/** `\mathbb` and `\mathcal` letters; one without its own character stays the letter. */
export const LETTER_SETS: ReadonlyMap<string, ReadonlyMap<string, string>> = new Map([
  ["mathbb", DOUBLE],
  ["mathcal", SCRIPT],
  ["mathscr", SCRIPT],
]);

const NEGATED: ReadonlyMap<string, string> = new Map([
  ["=", "≠"],
  ["∈", "∉"],
  ["<", "≮"],
  [">", "≯"],
  ["≤", "≰"],
  ["≥", "≱"],
  ["⊂", "⊄"],
  ["⊆", "⊈"],
  ["∃", "∄"],
  ["≡", "≢"],
  ["∼", "≁"],
  ["≈", "≉"],
]);
export const negated = (text: string) => NEGATED.get(text) ?? `${text}\u0338`;

/** What a character typed as itself is in a formula, and how it is drawn when not as itself. */
export const ROLES: Readonly<Record<string, SymbolRole>> = {
  "+": "bin",
  "-": "bin",
  "−": "bin",
  "*": "bin",
  "·": "bin",
  "×": "bin",
  "±": "bin",
  "=": "rel",
  "<": "rel",
  ">": "rel",
  "≤": "rel",
  "≥": "rel",
  "≠": "rel",
  "≈": "rel",
  "∈": "rel",
  "→": "rel",
  "⇒": "rel",
  ":": "rel",
  "(": "open",
  "[": "open",
  ")": "close",
  "]": "close",
  ",": "punct",
  ";": "punct",
};
export const DRAWN: Readonly<Record<string, string>> = { "-": "−", "*": "∗" };

interface Environment {
  open: string;
  close: string;
  align: "center" | "left" | "equation";
}
/** `\begin{…}`: the brackets around its table and how the columns stand. */
export const ENVIRONMENTS: ReadonlyMap<string, Environment> = new Map<string, Environment>([
  ["matrix", { open: "", close: "", align: "center" }],
  ["smallmatrix", { open: "", close: "", align: "center" }],
  ["array", { open: "", close: "", align: "center" }],
  ["pmatrix", { open: "(", close: ")", align: "center" }],
  ["bmatrix", { open: "[", close: "]", align: "center" }],
  ["Bmatrix", { open: "{", close: "}", align: "center" }],
  ["vmatrix", { open: "|", close: "|", align: "center" }],
  ["Vmatrix", { open: "‖", close: "‖", align: "center" }],
  ["cases", { open: "{", close: "", align: "left" }],
  ["aligned", { open: "", close: "", align: "equation" }],
  ["align", { open: "", close: "", align: "equation" }],
  ["split", { open: "", close: "", align: "equation" }],
  ["gathered", { open: "", close: "", align: "center" }],
  ["gather", { open: "", close: "", align: "center" }],
  ["equation", { open: "", close: "", align: "center" }],
]);
