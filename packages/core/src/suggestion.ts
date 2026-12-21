/**
 * "Fehlt etwas?": the request the app sends to the author's receiver (`quellen-wunsch`, POST /v1/wunsch) when a student misses a
 * source, a feature or their programme. It holds only what the student typed or picked in the sheet, plus the app version: no
 * name, login or device id. The limits and the fields per kind mirror the receiver, which rejects anything else, so a body this
 * builds is always accepted.
 */
import { cleanLine } from "./text";

export type SuggestionKind = "source" | "feature" | "programme";
export type SuggestionChannel = "instagram" | "web" | "newsletter" | "other";

export interface SuggestionInput {
  kind: SuggestionKind;
  /** What is missing, in the student's words. */
  text?: string;
  /** The programme as the sheet shows it: the student's own for a source or a feature, the missing one for a programme. */
  programme?: string;
  /** Source only: the group, as named in the source list. */
  group?: string;
  channel?: SuggestionChannel;
  /** Source only: link or name. */
  where?: string;
  appVersion?: string;
}

export type SuggestionField = "text" | "programme" | "group" | "channel" | "where";

export const SUGGESTION_LIMITS: Readonly<Record<Exclude<SuggestionField, "channel">, number>> = {
  text: 500,
  programme: 80,
  group: 80,
  where: 300,
};

/** The receiver on the author's server, reachable from the internet only once the sheet ships. */
export const SUGGESTION_URL = "https://studium.tail32828b.ts.net:8443/v1/wunsch";

/**
 * For a missing programme the programme field is the one missing, as the receiver reads it, and the text an optional note; the
 * student's own programme doesn't go along (Philip, 16.11.: it went in that field, and the missing one in the text).
 */
const FIELDS: Readonly<
  Record<SuggestionKind, { required: readonly SuggestionField[]; optional: readonly SuggestionField[] }>
> = {
  source: { required: ["channel", "where"], optional: ["group", "text", "programme"] },
  feature: { required: ["text"], optional: ["programme"] },
  programme: { required: ["programme"], optional: ["text"] },
};
const KIND: Readonly<Record<SuggestionKind, string>> = {
  source: "quelle",
  feature: "funktion",
  programme: "studiengang",
};
const CHANNEL: Readonly<Record<SuggestionChannel, string>> = {
  instagram: "instagram",
  web: "web",
  newsletter: "newsletter",
  other: "andere",
};
const WIRE: Readonly<Record<SuggestionField, string>> = {
  text: "text",
  programme: "studiengang",
  group: "gruppe",
  channel: "kanal",
  where: "angabe",
};
const APP_VERSION_MAX = 20;

export type SuggestionBody =
  | { kind: "ok"; json: string }
  | { kind: "invalid"; field: SuggestionField; problem: "missing" | "tooLong" };

/** The JSON body for one request, or the first field the student still has to fill in or shorten. */
export function suggestionBody(input: SuggestionInput): SuggestionBody {
  const { required, optional } = FIELDS[input.kind];
  const body: Record<string, string> = { art: KIND[input.kind] };
  for (const field of [...required, ...optional]) {
    const value = field === "channel" ? (input.channel ? CHANNEL[input.channel] : "") : cleanLine(input[field] ?? "");
    if (!value) {
      if (required.includes(field)) return { kind: "invalid", field, problem: "missing" };
      continue;
    }
    if (field !== "channel" && value.length > SUGGESTION_LIMITS[field])
      return { kind: "invalid", field, problem: "tooLong" };
    body[WIRE[field]] = value;
  }
  const version = cleanLine(input.appVersion ?? "").slice(0, APP_VERSION_MAX);
  if (version) body.app = version;
  return { kind: "ok", json: JSON.stringify(body) };
}

/** A JSON POST without cookies that resolves with the HTTP status. May throw on network errors; that becomes `offline`. */
export type PostJson = (url: string, json: string) => Promise<number>;

export type SuggestionResult =
  | { kind: "sent" }
  | { kind: "invalid"; field: SuggestionField; problem: "missing" | "tooLong" }
  /** Nothing went out: no connection, or the receiver didn't answer. The sheet keeps what the student typed. */
  | { kind: "offline" }
  /** The receiver's limit per sender is reached (429); later works again. */
  | { kind: "tooMany" }
  /** Refused or full (any other status). */
  | { kind: "failed"; status: number };

/** Sends one request. There is no queue: a request that didn't go out is the student's to send again. */
export async function sendSuggestion(post: PostJson, input: SuggestionInput): Promise<SuggestionResult> {
  const body = suggestionBody(input);
  if (body.kind === "invalid") return body;
  let status: number;
  try {
    status = await post(SUGGESTION_URL, body.json);
  } catch {
    return { kind: "offline" };
  }
  if (status === 201) return { kind: "sent" };
  return status === 429 ? { kind: "tooMany" } : { kind: "failed", status };
}
