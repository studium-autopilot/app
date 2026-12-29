/**
 * Tab-separated card lists as Anki ("Notes in Plain Text") and Quizlet export them: one note per row, first field front, second
 * field back; a list with semicolons (Excel's German CSV) with `separator`. Anki's header lines (`#separator:`, `#html:`, `#guid
 * column:`, `#notetype column:`, `#deck column:`, `#tags column:`) are honoured, a sub-deck ("Statistik::Kapitel 2") becomes the
 * chapter; quoted fields may hold tabs, line breaks and doubled quotes. The Anki guid becomes the note's source key, so importing
 * the same export again updates notes instead of duplicating them. The app's own file (`deckFile`, `#app:`) has the same form: its guid
 * is the note's id, its note type the note's kind, a column names the chapter, and its text is taken exactly as it stands.
 */
import { cleanText } from "../text";
import { hasCloze } from "./cloze";
import { NOTE_ID, type NoteKind } from "./cards";
import type { ParsedNote } from "./parseText";

export type TsvWarningCode = "missingBack" | "mediaDropped" | "emptyRow";

export interface TsvResult {
  notes: (ParsedNote & { sourceKey: string | null; chapterStated?: boolean })[];
  warnings: { code: TsvWarningCode; line: number }[];
}

const SEPARATORS: Readonly<Record<string, string>> = {
  tab: "\t",
  comma: ",",
  semicolon: ";",
  space: " ",
  pipe: "|",
  colon: ":",
};

type MetaColumn = "guid" | "notetype" | "deck" | "tags" | "chapter";

interface Header {
  separator: string;
  html: boolean;
  /** Written by this app. */
  app: boolean;
  meta: Map<MetaColumn, number>;
  lines: number;
}

function readHeader(lines: readonly string[], separator: string): Header {
  const header: Header = { separator, html: false, app: false, meta: new Map(), lines: 0 };
  for (const line of lines) {
    const match = /^#([a-z ]+):(.*)$/i.exec(line.trim());
    if (!match) break;
    header.lines++;
    const key = (match[1] ?? "").trim().toLowerCase();
    const value = (match[2] ?? "").trim();
    if (key === "separator") header.separator = SEPARATORS[value.toLowerCase()] ?? (value.length === 1 ? value : "\t");
    else if (key === "html") header.html = value.toLowerCase() === "true";
    else if (key === "app") header.app = true;
    else {
      const column = /^(guid|notetype|deck|tags|chapter) column$/.exec(key);
      if (column && /^\d+$/.test(value)) header.meta.set(column[1] as MetaColumn, Number(value) - 1);
    }
  }
  return header;
}

/** A quoted field starting at `start`; null when no closing quote ends the field (then the quote is plain text). */
function readQuoted(text: string, start: number, separator: string): { value: string; end: number } | null {
  let value = "";
  for (let j = start + 1; j < text.length; j++) {
    if (text[j] !== '"') {
      value += text[j];
      continue;
    }
    if (text[j + 1] === '"') {
      value += '"';
      j++;
      continue;
    }
    const next = text[j + 1];
    return next === undefined || next === separator || next === "\n" ? { value, end: j + 1 } : null;
  }
  return null;
}

/** Rows of fields with their 1-based start line. */
function readRows(text: string, separator: string, firstLine: number): { fields: string[]; line: number }[] {
  const rows: { fields: string[]; line: number }[] = [];
  let fields: string[] = [];
  let line = firstLine;
  let rowLine = firstLine;
  let i = 0;
  for (;;) {
    const quoted = text[i] === '"' ? readQuoted(text, i, separator) : null;
    if (quoted) {
      fields.push(quoted.value);
      line += quoted.value.split("\n").length - 1;
      i = quoted.end;
    } else {
      let j = i;
      while (j < text.length && text[j] !== separator && text[j] !== "\n") j++;
      fields.push(text.slice(i, j));
      i = j;
    }
    if (i >= text.length) {
      rows.push({ fields, line: rowLine });
      return rows;
    }
    if (text[i] === "\n") {
      rows.push({ fields, line: rowLine });
      fields = [];
      line++;
      rowLine = line;
    }
    i++;
  }
}

const ENTITIES: ReadonlyMap<string, string> = new Map(
  `amp:& lt:< gt:> quot:" apos:' auml:ä ouml:ö uuml:ü Auml:Ä Ouml:Ö Uuml:Ü szlig:ß euro:€ sect:§ deg:° eacute:é egrave:è agrave:à ecirc:ê ccedil:ç Eacute:É Egrave:È Agrave:À Ccedil:Ç
   ndash:– mdash:— hellip:… bdquo:„ ldquo:“ rdquo:” laquo:« raquo:» middot:· bull:• times:× divide:÷ plusmn:± minus:− le:≤ ge:≥ ne:≠
   asymp:≈ rarr:→ larr:← rArr:⇒ hArr:⇔ infin:∞ sum:∑ radic:√ part:∂ isin:∈ sup2:² sup3:³ frac12:½ alpha:α beta:β gamma:γ delta:δ
   epsilon:ε zeta:ζ eta:η theta:θ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π rho:ρ sigma:σ sigmaf:ς tau:τ upsilon:υ phi:φ chi:χ
   psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Phi:Φ Psi:Ψ Omega:Ω`
    .split(/\s+/)
    .map((pair): [string, string] => [pair.slice(0, pair.indexOf(":")), pair.slice(pair.indexOf(":") + 1)]),
);

function htmlToText(html: string): { text: string; media: boolean } {
  const media = /<img\b|\[sound:/i.test(html);
  const text = html
    .replace(/\[sound:[^\]]*\]/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:div|p|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
      }
      // Names differ by case (&Gamma; and &gamma;); only the oldest ones are also seen in capitals. An unknown one stays as typed.
      const name = /^(?:amp|lt|gt|quot|apos|nbsp)$/i.test(e) ? e.toLowerCase() : e;
      return name === "nbsp" ? " " : (ENTITIES.get(name) ?? m);
    });
  return { text, media };
}

function kindOf(notetype: string | undefined, front: string): NoteKind {
  if (notetype === "basic" || notetype === "reversed" || notetype === "cloze") return notetype;
  if (notetype && /cloze|lückentext/i.test(notetype)) return "cloze";
  if (notetype && /revers|umgekehrt/i.test(notetype)) return "reversed";
  return hasCloze(front) ? "cloze" : "basic";
}

/** The last part of a sub-deck's name, or null for a deck without one. */
const subDeck = (name: string | undefined) =>
  name?.includes("::") ? cleanText(name.split("::").pop() ?? "") || null : null;

/** Whether every row of `text` has a `separator` outside quotes, so that it can be a list of cards and not prose. */
export function isSeparated(text: string, separator: string): boolean {
  const rows = readRows(text.replace(/\r\n?/g, "\n").trim(), separator, 1);
  return rows.every((row) => row.fields.length > 1 || !row.fields[0]?.trim());
}

/** Whether it is a table as a spreadsheet saves one: as many fields in every row, the first two filled. */
export function isTable(text: string, separator: string): boolean {
  const rows = readRows(text.replace(/\r\n?/g, "\n").trim(), separator, 1).map((row) => row.fields);
  const columns = rows[0]?.length ?? 0;
  return columns > 1 && rows.every((fields) => fields.length === columns && fields[0]?.trim() && fields[1]?.trim());
}

export function parseTsv(input: string, separator = "\t"): TsvResult {
  const normalized = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "");
  const lines = normalized.split("\n");
  const header = readHeader(lines, separator);
  const body = lines.slice(header.lines).join("\n");
  const out: TsvResult = { notes: [], warnings: [] };
  if (!body.trim()) return out;
  const metaColumns = new Set(header.meta.values());
  for (const row of readRows(body, header.separator, header.lines + 1)) {
    if (row.fields.every((f) => !f.trim())) {
      out.warnings.push({ code: "emptyRow", line: row.line });
      continue;
    }
    const content = row.fields.filter((_f, i) => !metaColumns.has(i));
    let media = false;
    const clean = (value: string | undefined) => {
      if (header.app) return value ?? "";
      if (!header.html) return cleanText(value ?? "");
      const converted = htmlToText(value ?? "");
      media = media || converted.media;
      return cleanText(converted.text);
    };
    const front = clean(content[0]);
    const back = clean(content[1]);
    const notetypeColumn = header.meta.get("notetype");
    const kind = kindOf(notetypeColumn === undefined ? undefined : row.fields[notetypeColumn], front);
    if (media) out.warnings.push({ code: "mediaDropped", line: row.line });
    if (!front.trim() || (kind !== "cloze" && !back.trim())) {
      out.warnings.push({ code: "missingBack", line: row.line });
      continue;
    }
    const deckColumn = header.meta.get("deck");
    const guidColumn = header.meta.get("guid");
    const guid = guidColumn === undefined ? "" : (row.fields[guidColumn] ?? "").trim();
    const chapterColumn = header.meta.get("chapter");
    out.notes.push({
      kind,
      front,
      back,
      // Another program's guid may look like a note's id and be no card of this app.
      id: header.app && NOTE_ID.test(guid) ? guid : null,
      ...(chapterColumn === undefined
        ? { chapter: subDeck(deckColumn === undefined ? undefined : row.fields[deckColumn]) }
        : { chapter: row.fields[chapterColumn]?.trim() || null, chapterStated: true }),
      line: row.line,
      lastLine: row.line,
      sourceKey: guid ? `anki:${guid}` : null,
    });
  }
  return out;
}
