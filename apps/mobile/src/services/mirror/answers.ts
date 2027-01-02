/** What the answers of the student's server mean: which problem one is, and which blobs are there and whole. */
import type { ManifestFile, MirrorEntry } from "@studium-autopilot/uni";
import type { MirrorAnswer } from "../../native/mirrorHttp";
import type { MirrorProblem, MirrorValues } from "./values";

export type AnswerProblem = Extract<MirrorProblem, "unreachable" | "login" | "full" | "server">;

/** The problem an answer means, null when it is one of `ok`. */
export function problemOf(answer: { status: number } | null, ok: readonly number[]): AnswerProblem | null {
  if (answer === null) return "unreachable";
  if (ok.includes(answer.status)) return null;
  if (answer.status === 401 || answer.status === 403) return "login";
  if (answer.status === 507 || answer.status === 413) return "full";
  return "server";
}

interface BlobQuestion {
  /** The files this device has. */
  entries: readonly MirrorEntry[];
  /** The files the server's manifest names. */
  server: readonly ManifestFile[];
  unnamed: MirrorValues["unnamed"];
  deleted: ReadonlySet<string>;
  /** Blobs that are there and whole: what is asked for joins or leaves them. */
  known: Set<string>;
  /** See `MirrorValues.oddSizes`: one that no longer holds leaves it. */
  oddSizes: Map<string, number>;
  /** Blobs to ask for although they are known. */
  again: ReadonlySet<string>;
  head(sha: string): Promise<MirrorAnswer | null>;
  /** The push's time is over: the rest stays unasked. */
  over(): boolean;
}

/**
 * Asks for every blob not in `known`, and for those of `again`. In `gone`: what isn't there, or only as a part nothing can
 * complete. In `odd`: what is there with another size than it has, and that size.
 */
export async function askForBlobs({
  entries,
  server,
  unnamed,
  deleted,
  known,
  oddSizes,
  again,
  head,
  over,
}: BlobQuestion): Promise<{ gone: Set<string>; odd: Map<string, number>; problem: AnswerProblem | null }> {
  const gone = new Set<string>();
  const odd = new Map<string, number>();
  // One that is there, but not whole, or nothing says that it is, is neither known, so it goes up again and replaces nothing, nor gone.
  const asked = new Set<string>();
  const here = new Set(entries.map((entry) => entry.sha256));
  const settled = new Set([...entries.map((entry) => entry.id), ...deleted]);
  const listed = new Set(server.map((file) => file.sha256));
  for (const { sha256: sha, size, ...one } of [...entries, ...server, ...unnamed.map(({ file }) => file)]) {
    if (over()) break;
    if (asked.has(sha) || (known.has(sha) && !again.has(sha))) continue;
    const answer = await head(sha);
    if (answer === null && over()) break;
    const problem = problemOf(answer, [200, 404]);
    if (problem) return { gone, odd, problem };
    asked.add(sha);
    // Some servers keep what arrived of an upload that was cut off (rclone). One that names no size is taken at its word only for
    // what it confirmed before: what a manifest names, or an upload of a push that ended before its manifest.
    const whole =
      answer?.status === 200 &&
      (answer.size === undefined
        ? listed.has(sha) || known.has(sha)
        : answer.size === size || answer.size === oddSizes.get(sha));
    if (whole) {
      known.add(sha);
      continue;
    }
    known.delete(sha);
    oddSizes.delete(sha);
    if (answer?.status === 200 && answer.size !== undefined) odd.set(sha, answer.size);
    if (answer?.status !== 200) gone.add(sha);
    // No list names it, and this device has the file with other content or not at all: nothing can complete a part. Without a
    // size it may be the whole one, which counts only while the file is out of reach.
    else if (
      !here.has(sha) &&
      !listed.has(sha) &&
      (answer.size !== undefined || settled.has("id" in one ? one.id : one.iliasId))
    )
      gone.add(sha);
  }
  return { gone, odd, problem: null };
}
