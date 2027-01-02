/**
 * The links that open the Windows app (`studiumautopilot://termine`, docs/desktop.md): which ones it takes. The phones hand every link
 * to the router; on Windows a link arrives as an argument of the exe, where any website and any program can put text, so the main
 * process (`apps/desktop/src/main/launch.ts`) takes only a page named here and refuses the rest. A link opens a page and no more:
 * parameters that make a page do something by itself (`/abgleich?code=1` shows a code) are not taken.
 */
import { APP_SCHEME, APPROVAL_PATH, isApprovalToken } from "@studium-autopilot/connector/client";

/** The pages a link may open, by the first part of their path; why others aren't among them: `runtime/outsideLink.test.ts`. */
export const LINKED_PAGES: ReadonlySet<string> = new Set([
  "",
  "abgleich",
  "aenderungen",
  "aktualisierungen",
  "eigener-server",
  "einstellungen",
  "karteikarten",
  "ki-assistent",
  "kontakte",
  "lernplan",
  "lernsitzung",
  "lizenzen",
  "mail-neu",
  "mensa",
  "postfach",
  "pruefungen",
  "quellen",
  "studiengang",
  "studium",
  "teilfach",
  "termin-neu",
  "termine",
  "uni-login",
  "unterlagen",
  "urlaubssemester",
  "vorname",
  "wunsch",
  "zielnote",
  // Gone, but links to them still open what took them over (`runtime/pages.ts#replacedPath`).
  "anmeldungen",
  "stundenplan",
  // The Obsidian plugin's link to the first start.
  "einrichtung",
]);

/** The parameters links carry, each only on its page. */
const QUERIES: Readonly<Record<string, RegExp>> = {
  "/termine": /^ab=laeuft$/,
  "/unterlagen/kursseite": /^folder=[\w.:%-]+$/,
  "/einrichtung": /^[\w.=&%+-]+$/,
};

/** Longer than any link to a page; an approval's token has 600 characters at most. */
const LONGEST = 1024;

/** The scheme, then a path of plain characters and maybe a query: no space, quote, backslash or control character anywhere. */
const PART = "[\\w.~:@!$&'()*+,;=%-]+";
const LINK = new RegExp(`^${APP_SCHEME}:/{1,3}((?:${PART}(?:/${PART})*)?)/?(?:\\?([\\w.~:@=&%+-]*))?$`);

/** A part of a path that is safe when decoded: no way up, nothing unreadable. Slashes in it are an id's (`ilias:exc/5310/submission`). */
function plainPart(part: string): boolean {
  try {
    const decoded = decodeURIComponent(part);
    // eslint-disable-next-line no-control-regex -- a control character is what this looks for
    if (/[\\\u0000-\u001f\u007f]/.test(decoded)) return false;
    return !decoded.startsWith("/") && decoded.split("/").every((piece) => piece !== "." && piece !== "..");
  } catch {
    return false;
  }
}

/** The app's path `link` opens (`/termine/…`, `/approve/<token>`), or null for anything that isn't a link this app takes. */
export function linkedPage(link: unknown): string | null {
  if (typeof link !== "string" || link.length > LONGEST) return null;
  const match = LINK.exec(link);
  if (!match) return null;
  const path = `/${match[1] ?? ""}`;
  const query = match[2];
  if (path.startsWith(APPROVAL_PATH))
    return query === undefined && isApprovalToken(path.slice(APPROVAL_PATH.length)) ? path : null;
  const parts = path.slice(1).split("/");
  if (!LINKED_PAGES.has(parts[0] ?? "") || !parts.every(plainPart)) return null;
  if (query === undefined) return path;
  return QUERIES[path]?.test(query) ? `${path}?${query}` : null;
}
