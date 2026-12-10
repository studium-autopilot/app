/**
 * Which directive comments switch off AGENTS.md rule 1's `max-lines`: one that names `max-lines` (disable, disable-line,
 * disable-next-line, a config comment), one that names `studium/no-disable-max-lines` (that would hide the others), or a bare
 * disable (which includes `max-lines`). A reason after " -- " is not read. The ESLint rule `studium/no-disable-max-lines` and
 * `scripts/lint-bypass.mjs` (outside ESLint, where a config comment can't switch it off) both judge comments by this.
 *
 * ESLint's own test for a directive comment: its trimmed text starts with one of these words.
 */
const DIRECTIVE = /^(eslint-disable-next-line|eslint-disable-line|eslint-disable|eslint)(?:\s|$)/u;
/** Separators between the names in a comment: a disable list uses commas, a config comment ("eslint max-lines: 0") colons and quotes. */
const LISTED = /[\s,:'"]+/u;
/** What turns the 300-line rule off, or turns this rule off to get there. */
const GUARDED = new Set(["max-lines", "studium/no-disable-max-lines"]);

/** For a comment's text (without its markers): "named", "bare", or null when it doesn't switch max-lines off. */
export function maxLinesDirective(value) {
  const text = value.trim();
  const word = DIRECTIVE.exec(text)?.[1];
  if (!word) return null;
  const names = text.slice(word.length).split(/\s-{2,}\s/u)[0].split(LISTED).filter(Boolean);
  if (names.some((name) => GUARDED.has(name))) return "named";
  return word.startsWith("eslint-disable") && names.length === 0 ? "bare" : null;
}
