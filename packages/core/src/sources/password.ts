/**
 * Course and assignment titles in ILIAS sometimes carry the course's join password ("Statistik (Passwort: Igel42)"). Wherever such
 * a title is kept or shown, it is cut before the password; when no clean part remains, nothing is kept. Only clear markers count,
 * so "Passwortsicherheit", "Key Concepts" or "KW 42 Vorlesung" stay as they are.
 */
import { cleanLine, nfkc } from "../text";

/** One optional separator between letters catches "Pass-wort" and "P a s s w o r t". */
const loose = (word: string) => [...word].map((ch) => (ch === " " ? "\\s+" : ch)).join("[\\s._-]?");
const STRONG_WORDS = [
  "passwort",
  "passwört",
  "passwoert",
  "password",
  "passwd",
  "pwd",
  "kennwort",
  "kennwört",
  "kennwoert",
  "passcode",
  "kenncode",
  "zugangscode",
  "einschreibecode",
  "beitrittscode",
  "mot de passe",
  "enrolment key",
  "enrollment key",
  "zugangsdaten",
  "einschreibeschlüssel",
  "beitrittsschlüssel",
  "zugangsschlüssel",
  "kursschlüssel",
  "schlüsselwort",
];
/** A strong marker, its plural or genitive, but not the start of a longer word ("Passwortsicherheit"). */
const STRONG = new RegExp(`(?:${STRONG_WORDS.map(loose).join("|")})(?:e?r|s|e)?(?![\\p{L}])|(?:passw|kennw)\\.`, "giu");
/** "PW", "P/W", "pw." as an abbreviation. */
const PW = /p[\s./_-]?w\.?(?![\p{L}])/giu;
/** Words that only mark a password when a value that looks like one follows: "Key: x7Q", "Code = 1234". */
const WEAK = /(?:key|code|pin|pass|zugang|login|secret|kw|schlüssel)\s*[:=]\s*(\S+)/giu;
const SEPARATOR_BEFORE = /[([{|,;:–—\-/·]\s*$/u;
const TRAILING = /[\s([{<\-–—:;,|/·.]+$/u;

/** Markers are looked for in NFKC (full-width letters read as plain ones); a title without one keeps its own forms ("R²", "½"). */
export function withoutPassword(title: string): string {
  const line = cleanLine(title);
  const text = nfkc(line);
  const marker = firstMarker(text);
  if (!marker) return line;
  const before = text.slice(0, marker.start);
  const separated = SEPARATOR_BEFORE.test(before) || /^\s*[:=]/.test(text.slice(marker.end));
  return separated ? before.replace(TRAILING, "").trim() : "";
}

/** True when the text holds something that looks like a password. */
export function mayContainPassword(text: string): boolean {
  return firstMarker(nfkc(cleanLine(text))) !== null;
}

function firstMarker(text: string): { start: number; end: number } | null {
  const found: { start: number; end: number }[] = [];
  for (const match of text.matchAll(STRONG)) {
    found.push({ start: wordStart(text, match.index ?? 0), end: (match.index ?? 0) + match[0].length });
  }
  for (const match of text.matchAll(PW)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const prefix = text.slice(wordStart(text, start), start).toLowerCase();
    if (prefix && prefix !== "kurs" && prefix !== "beitritts") continue;
    const after = text.slice(end);
    const before = text.slice(0, start);
    if (/^\d|^\s*[:=]/.test(after) || prefix || SEPARATOR_BEFORE.test(before) || !before.trim()) {
      found.push({ start: start - prefix.length, end });
    }
  }
  for (const match of text.matchAll(WEAK)) {
    const start = match.index ?? 0;
    // Standalone words only: "Kompass: 3" is no password.
    if (start > 0 && /\p{L}/u.test(text.charAt(start - 1))) continue;
    const value = (match[1] ?? "").replace(/[.,;:!?)\]}]+$/u, "");
    if (/\d|[^\p{L}]|\p{Ll}\p{Lu}/u.test(value)) found.push({ start, end: start + match[0].search(/\s*[:=]/u) });
  }
  found.sort((a, b) => a.start - b.start);
  return found[0] ?? null;
}

function wordStart(text: string, index: number): number {
  let start = index;
  while (start > 0 && /\p{L}/u.test(text.charAt(start - 1))) start--;
  return start;
}
