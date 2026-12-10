// The directive comments that would switch off AGENTS.md rule 1's `max-lines` in a file the lint reads, found outside ESLint. In
// ESLint, `/* eslint studium/no-disable-max-lines: 0, max-lines: 0 */` switches off the rule that rejects such comments before
// it runs, so the lint can't see it; scripts/check-line-limit.mjs runs this over every tracked JavaScript and TypeScript file.
// Comments are read by the parser the lint uses, so a directive's text inside a string (a lint rule's test) is no comment.
import tseslint from "typescript-eslint";
import { maxLinesDirective } from "./eslint/directives.mjs";

/** What the lint reads: every JavaScript and TypeScript file git tracks. */
export const PATTERNS = ["*.js", "*.jsx", "*.mjs", "*.cjs", "*.ts", "*.tsx", "*.mts", "*.cts"];

/** Only a file that names ESLint and the guarded rule may hold such a comment; the rest isn't parsed. */
const MAY_HOLD = /eslint/u;
const NAMES_GUARDED = /max-lines|eslint-disable/u;

/** The comments of a file, as the lint's parser reads them; null when it can't parse the file. */
function comments(path, text) {
  try {
    const jsx = /\.(tsx|jsx)$/u.test(path);
    return tseslint.parser.parseForESLint(text, { comment: true, loc: true, range: true, ecmaFeatures: { jsx }, filePath: path }).ast.comments;
  } catch {
    return null;
  }
}

/** One message per comment in `text` (the file `path`) that switches max-lines off; a file the parser can't read is one too. */
export function bypasses(path, text) {
  if (!MAY_HOLD.test(text) || !NAMES_GUARDED.test(text)) return [];
  const found = comments(path, text);
  if (found === null) return [`${path}: can't be parsed, so its comments can't be checked for a max-lines bypass`];
  return found
    .filter((comment) => maxLinesDirective(comment.value) !== null)
    .map(
      (comment) =>
        `${path}:${comment.loc.start.line}: a comment switches off max-lines or the rule guarding it (AGENTS.md rule 1 has no exception): split the file by concept, never at the line`,
    );
}
