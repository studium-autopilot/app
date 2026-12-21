import type { LineRun } from "@studium-autopilot/uni";
import type { FolderContents, FolderRow } from "../../state/documents";

/** A link in a teacher's page that the app opens: an address on the web or in ILIAS, or a mail address. */
export type PageLinkTarget = NonNullable<LineRun["target"]>;

export type LinkDestination =
  | { kind: "folder"; row: FolderRow }
  | { kind: "browser"; url: string }
  | { kind: "mail"; to: string };

/** A link this short as set ("Blatt 11", "Aufzeichnung") stays on one line: split, the underline ran on under the space at the break. */
const ONE_LINE = 24;

/**
 * The longest link a phone's line holds whole at the largest text size (`Txt` stops at 2×), by the text's variant: a body
 * line (a Kursseite row) fits 21 letters on the web ("Vorlesungsaufzeichnun" before its "g"), one fewer leaves room; a meta
 * line (the details of "Diese Woche") keeps a 24-letter part whole (`keepParts`).
 */
export const WHOLE_LINK = { body: 20, meta: 24 } as const;

/**
 * A link's name as set on the screen (`shown`: soft hyphens, a table's dates). One that fits a phone's `line` at every text
 * size loses its soft hyphens and moves to the next line whole ("Video: Aufzeichnung", not "Auf-/zeichnung"). A longer one
 * keeps them, so a word too long for that line breaks with a hyphen ("Vorlesungs-/aufzeichnung", not "Vorlesungsaufzeichnun/g"),
 * and its spaces break unless it is short as set.
 */
export function linkName(shown: string, line: number = WHOLE_LINK.body): string {
  const name = shown.replace(/­/g, "");
  const set = name.length <= line ? name : shown;
  return set.length <= ONE_LINE ? set.replace(/ /g, " ") : set;
}

/**
 * Where a tapped link in a teacher's page goes: a folder, session, group or content page of ILIAS that the app shows opens its
 * own screen (the files at hand, no second login in Safari); a mail address opens a new mail to it in the app's Postfach, as a
 * mailto link in a mail does; every other address opens in Safari. The app itself never fetches a link's target.
 */
export function linkDestination(
  target: PageLinkTarget,
  folder: (id: string) => FolderContents | null,
): LinkDestination {
  if (target.kind === "mail") return { kind: "mail", to: target.address };
  const shown = target.kind === "ilias" && target.refId !== null ? folder(target.refId) : null;
  return shown ? { kind: "folder", row: shown.folder } : { kind: "browser", url: target.url };
}
