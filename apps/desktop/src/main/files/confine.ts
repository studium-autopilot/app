/**
 * The renderer names files by the app's relative paths (`native/files.ts`): `Documents/…` (also `Device/…`) for the student's
 * folder, `tmp/…` for downloads in flight, and in it `tmp/postfach/…` (`DESKTOP_ATTACHMENTS`) for opened mail attachments, which
 * live in a folder of their own outside the app data (`profile.ts`). This maps them onto the three folders the Windows app owns
 * and refuses everything else:
 * another top folder (`iCloud/…` has none here), an absolute or drive path, `..`, `.` or an empty segment, a backslash, a colon
 * (drive letters, alternate data streams), control characters, Windows' device names. A path that passes stays inside its folder
 * by construction; `insideReal` also follows junctions and links the student may have put into the folder.
 */
import { realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { DESKTOP_ATTACHMENTS } from "../../../../mobile/src/native/desktopBridge";

export interface Roots {
  /** The student's folder in Explorer: `Documents\Studium Autopilot`. */
  documents: string;
  /** The app's own temporary folder (in its app-data folder). */
  tmp: string;
  /** Opened mail attachments, the renderer's `tmp/postfach/…`: in Windows' temporary folder, where other programs find them. */
  attachments: string;
}

export class PathRefused extends Error {
  constructor() {
    // Never the path itself: it may be any string the renderer sent.
    super("path refused");
    this.name = "PathRefused";
  }
}

export const MAX_APP_PATH = 4096;

const TOPS: Readonly<Record<string, keyof Roots>> = { Documents: "documents", Device: "documents", tmp: "tmp" };
// Reserved characters; controls (also DEL) are checked by code point. Windows' device names with or without an extension.
const BAD_SEGMENT = /[\\/:*?"<>|]/;
const hasControl = (text: string) =>
  [...text].some((character) => character.charCodeAt(0) < 0x20 || character.charCodeAt(0) === 0x7f);
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;

const isSafeSegment = (segment: string): boolean =>
  segment !== "" &&
  segment !== "." &&
  segment !== ".." &&
  !BAD_SEGMENT.test(segment) &&
  !hasControl(segment) &&
  !DEVICE_NAME.test(segment) &&
  // Windows drops trailing dots and spaces, so "a." would name the file "a".
  !/[. ]$/.test(segment);

/** Throws `PathRefused` for a segment no app path may hold; `shellOpen.ts` checks the segments of a URI with it too. */
export function checkSegment(segment: string): void {
  if (!isSafeSegment(segment)) throw new PathRefused();
}

/** True for an app path whose root (`Documents`, `Device`, `tmp`) and segments stay inside its folder by syntax. */
export function isAppPath(path: string): boolean {
  if (path.length === 0 || path.length > MAX_APP_PATH) return false;
  const [top = "", ...rest] = path.split("/");
  return Object.hasOwn(TOPS, top) && rest.every(isSafeSegment);
}

const [ATTACHMENTS_TOP, ATTACHMENTS_NAME] = DESKTOP_ATTACHMENTS.split("/") as [string, string];

/** The root of an app path and its segments below that root; `tmp/postfach` in any case (Windows ignores it) is the attachments'. */
function placeOf(path: string): { root: keyof Roots; rest: string[] } {
  const [top = "", ...rest] = path.split("/");
  const root = Object.hasOwn(TOPS, top) ? TOPS[top] : undefined;
  if (!root) throw new PathRefused();
  if (top === ATTACHMENTS_TOP && rest[0]?.toLowerCase() === ATTACHMENTS_NAME)
    return { root: "attachments", rest: rest.slice(1) };
  return { root, rest };
}

/** The path on disk of an app path, or `PathRefused`. A root's own path (`Documents`, `tmp`, `tmp/postfach`) names that folder. */
export function confine(roots: Roots, path: string): string {
  if (typeof path !== "string" || path.length === 0 || path.length > MAX_APP_PATH) throw new PathRefused();
  const { root, rest } = placeOf(path);
  rest.forEach(checkSegment);
  const full = join(roots[root], ...rest);
  const inside = relative(roots[root], full);
  if (escapes(inside)) throw new PathRefused();
  return full;
}

/** True for a relative path that leads out of its base: `..` itself or `..` as its first segment, never a name like `..notes.pdf`. */
export const escapes = (inside: string): boolean =>
  inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside);

/** False for a root's own path (`Documents`, `tmp`, `tmp/postfach`): no call may move, write or delete the folder itself. */
export function belowRoot(path: string): boolean {
  if (typeof path !== "string") throw new PathRefused();
  return placeOf(path).rest.length > 0;
}

/** Which root an app path is under ("documents", "tmp" or "attachments"); `PathRefused` for any other. */
export function rootOf(path: string): keyof Roots {
  if (typeof path !== "string") throw new PathRefused();
  return placeOf(path).root;
}

const within = (parent: string, child: string) =>
  child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);

/**
 * True when the nearest existing ancestor of `full` (the file itself when it exists), with junctions and links resolved, is
 * still inside `root`: a junction the student put into the folder can't lead a write elsewhere on the disk.
 */
export async function insideReal(root: string, full: string): Promise<boolean> {
  const realRoot = await realpath(root);
  let probe = full;
  for (;;) {
    try {
      return within(realRoot, await realpath(probe));
    } catch {
      const parent = dirname(probe);
      if (parent === probe) return false;
      probe = parent;
    }
  }
}
