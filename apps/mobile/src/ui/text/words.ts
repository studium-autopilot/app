/**
 * How the app puts words together: a number and its noun, and the parts of a line between " · ". Screens import these from
 * `format.ts` instead of building text by hand (which said "1 Termine" and left "Üben · " with nothing after it).
 */

/** A part of a line that may be missing: `null`, `undefined`, `false` and "" are left out. */
export type Part = string | null | undefined | false;

/** Between the parts of a line. `keepParts` puts a no-break space before the "·", so a line never starts with it. */
const SEPARATOR = " · ";
/** The same between runs, which `keepParts` can't reach across: the no-break space is set here. */
const RUN_SEPARATOR = `\u00a0${SEPARATOR.trimStart()}`;

/** "Termin" for one, "Termine" for any other number (also 0): the noun alone, where the number stands elsewhere. */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** "1 Unterlage", "12 Unterlagen", "0 Unterlagen"; an adjective goes with the noun: `count(n, "neue Fassung", "neue Fassungen")`. */
export function count(n: number, one: string, many: string): string {
  return `${n} ${plural(n, one, many)}`;
}

/**
 * An exam registration several subjects share (`StudyEvent.sharedBy`) where its title has no room: cut after the first subject's
 * name, it read as that subject's alone.
 */
export const sharedRegistration = (subjects: number): string => `Prüfungsanmeldung für ${subjects} Fächer`;

/**
 * "Mo 12.10. · 10:15–11:45 · 1 Unterlage": the parts that are there, joined by " · ". A missing part leaves no separator behind
 * ("Üben", not "Üben · "). A part that is there twice stays twice: two courses may share a name, and a list never drops one.
 */
export function joinParts(...parts: readonly Part[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(SEPARATOR);
}

/** "Deutsch", "Deutsch und Spanisch", "Deutsch, Spanisch und Portugiesisch"; empty for none. */
export function listed(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;
}

/** A joined line without its first part, null when it doesn't begin with it: ("Mo 19.10. · 10:00–12:00", "Mo 19.10.") → "10:00–12:00". */
export function partAfter(line: string, first: string): string | null {
  return line.startsWith(`${first}${SEPARATOR}`) ? line.slice(first.length + SEPARATOR.length) : null;
}

/**
 * The same line drawn in runs of their own style (a warning word, a coloured count): one entry per part, `null` where it is missing,
 * and " · " in front of every part after the first that is there, so the separator takes that part's style; with `after`, behind
 * every part before the last that is there, in the style of the part before it (a row's coloured states: "neu · "). A no-break
 * space before the "·" keeps it at the end of a line, as `keepParts` does in one string.
 * `const [value, understood] = partRuns([readout.value, readout.understood])` → "12 Std.", " · 3 verstanden".
 */
export function partRuns(parts: readonly Part[], after = false): (string | null)[] {
  const shown = parts.flatMap((part, i) => (part ? [i] : []));
  return parts.map((part, i) => {
    if (!part) return null;
    const at = shown.indexOf(i);
    if (after) return at < shown.length - 1 ? `${part}${RUN_SEPARATOR}` : part;
    return at > 0 ? `${RUN_SEPARATOR}${part}` : part;
  });
}
