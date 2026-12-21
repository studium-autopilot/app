/**
 * RFC 5545 content lines: unfolding, then `NAME;PARAM=value;PARAM="quoted:value":VALUE`. Names and parameter names are case
 * insensitive (kept upper case), trailing whitespace is dropped, a quoted parameter value may hold `:`, `;` and `,`. Lines end in
 * CRLF, and a bare LF in such a file belongs to its value (ILIAS writes them into descriptions); a file without CRLF uses LF.
 */

export interface ContentLine {
  name: string;
  /** Parameter values, unquoted; of a list (`MEMBER="a","b"`) only the first. */
  params: Readonly<Record<string, string>>;
  /** The raw value: escapes are resolved per value type by the reader (`unescapeText`). */
  value: string;
}

export function contentLines(text: string): ContentLine[] {
  const body = text.replace(/^\uFEFF/, "");
  const unfolded: string[] = [];
  for (const raw of body.split(body.includes("\r\n") ? "\r\n" : "\n")) {
    // A line starting with one space or tab continues the previous line.
    if ((raw.startsWith(" ") || raw.startsWith("\t")) && unfolded.length) unfolded[unfolded.length - 1] += raw.slice(1);
    else unfolded.push(raw);
  }
  const lines: ContentLine[] = [];
  for (const raw of unfolded) {
    const line = raw.replace(/[ \t]+$/, "");
    const parsed = line ? contentLine(line) : null;
    if (parsed) lines.push(parsed);
  }
  return lines;
}

function contentLine(line: string): ContentLine | null {
  let i = 0;
  while (i < line.length && line[i] !== ";" && line[i] !== ":") i++;
  const name = line.slice(0, i).trim().toUpperCase();
  if (!name || i >= line.length) return null;
  const params: Record<string, string> = {};
  while (line[i] === ";") {
    const eq = line.indexOf("=", i);
    if (eq < 0) return null;
    let end = eq + 1;
    let quoted = false;
    for (; end < line.length && (quoted || (line[end] !== ";" && line[end] !== ":")); end++)
      if (line[end] === '"') quoted = !quoted;
    if (quoted) return null;
    params[
      line
        .slice(i + 1, eq)
        .trim()
        .toUpperCase()
    ] = line.slice(eq + 1, end).replace(/^"([^"]*)".*$/, "$1");
    i = end;
  }
  if (line[i] !== ":") return null;
  return { name, params, value: line.slice(i + 1) };
}

/** TEXT values: `\\` `\;` `\,` and `\n` / `\N` (a line break), in one pass so `\\n` stays a backslash and an "n". */
export function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));
}

/** The first item of a TEXT list (`CATEGORIES:Vorlesung,Pflicht`), up to the first unescaped comma. */
export function firstTextItem(value: string): string {
  return unescapeText(/^(?:[^,\\]|\\.)*/.exec(value)?.[0] ?? "");
}
