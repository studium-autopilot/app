// The YAML subset the template's notes use, and nothing more: top-level "key: value", quoted or bare scalars, "[]", block lists
// of scalars ("  - x") and of one-line flow mappings ("  - {a: 1, b: "x, y"}"). Anything else throws, so a changed note can't be
// misread silently.

function fail(path, message) {
  throw new Error(`frontmatter ${path}: ${message}`);
}

function scalar(raw, path) {
  const value = raw.trim();
  if (value === "") return "";
  if (value.startsWith('"')) {
    if (!value.endsWith('"') || value.length < 2) fail(path, `unterminated string ${value}`);
    return JSON.parse(value);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "[]") return [];
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (/^[{["']/.test(value)) fail(path, `unsupported value ${value}`);
  return value;
}

// "{plan: ba, fs: 3, titel: "A, B", ects: 6}" → object; commas inside quotes stay.
function flowMapping(raw, path) {
  const inner = raw.trim().slice(1, -1);
  const parts = [];
  let current = "";
  let quoted = false;
  for (const char of inner) {
    if (char === '"') quoted = !quoted;
    if (char === "," && !quoted) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  if (quoted) fail(path, `unterminated string in ${raw}`);
  if (current.trim()) parts.push(current);
  const result = {};
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon < 0) fail(path, `no key in ${part}`);
    result[part.slice(0, colon).trim()] = scalar(part.slice(colon + 1), path);
  }
  return result;
}

export function parseFrontmatter(text, path) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines[0] !== "---") fail(path, "no frontmatter");
  const end = lines.indexOf("---", 1);
  if (end < 0) fail(path, "frontmatter not closed");
  const result = {};
  let listKey = null;
  for (const line of lines.slice(1, end)) {
    if (line.trim() === "") continue;
    const item = /^ {2}- (.*)$/.exec(line);
    if (item) {
      if (!listKey) fail(path, `list item without key: ${line}`);
      const value = item[1].trim().startsWith("{") ? flowMapping(item[1], path) : scalar(item[1], path);
      if (!Array.isArray(result[listKey])) result[listKey] = [];
      result[listKey].push(value);
      continue;
    }
    const pair = /^([a-z_]+):(.*)$/.exec(line);
    if (!pair) fail(path, `unsupported line: ${line}`);
    const [, key, raw] = pair;
    // A key without a value is empty ("ergebnis:") unless list items follow.
    result[key] = scalar(raw, path);
    listKey = raw.trim() === "" ? key : null;
  }
  return result;
}
