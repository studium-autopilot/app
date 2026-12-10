/**
 * When the app sends its snapshot, says "nothing changed" (a heartbeat) or sends nothing, kept well below the server's limits
 * (at least 60 s apart, 50 a Berlin day, docs/connector.md › Limits) and Workers Free's 100,000 requests a day for everyone:
 * - a changed snapshot goes up when the last upload is 30 minutes old, at most 12 a Berlin day; a change in between waits for
 *   the next refresh, foreground or background after that, and no heartbeat claims nothing changed meanwhile;
 * - an unchanged one goes up again after 6 hours, so the assistant's "app refreshed" stays near the truth;
 * - otherwise a heartbeat when the server heard nothing for 3 hours, so it never warns that the app went quiet while it runs;
 * - never before a 429's `retry-after`;
 * - a Lernplan change applied since the last upload (`appliedAt`, which an upload clears) lets the next one go without the 30
 *   minutes, so the assistant sees the change soon: once the server's own spacing (a minute) has passed, still within the 12 a
 *   day and never before a 429's `retry-after`. One applied inside that minute goes when it is over (`spacingLeft`), while the
 *   app is in the foreground (`send.ts#sendWhenSpaced`), not only with the next contact.
 */
import type { AgentSnapshot, IsoDate } from "@studium-autopilot/core";
import type { ConnectorValues } from "../../data/deviceRepo";

export const UPLOAD_EVERY_MS = 30 * 60_000;
export const UPLOADS_PER_DAY = 12;
export const RESEND_AFTER_MS = 6 * 3_600_000;
export const HEARTBEAT_AFTER_MS = 3 * 3_600_000;
/** The server's own spacing of uploads (`linkApi.ts`): an upload sooner is a 429. */
export const SERVER_SPACING_MS = 60_000;

export type Contact = "upload" | "heartbeat" | "none";

export function nextContact(values: ConnectorValues, now: number, today: IsoDate, hash: string): Contact {
  if (values.waitUntil !== null && now < values.waitUntil) return "none";
  const changed = values.uploadHash !== hash;
  const uploadsToday = values.uploadDay === today ? values.uploads : 0;
  const applied = values.appliedAt !== null;
  const spaced = values.uploadAt === null || now - values.uploadAt >= (applied ? SERVER_SPACING_MS : UPLOAD_EVERY_MS);
  const mayUpload = spaced && uploadsToday < UPLOADS_PER_DAY;
  if (changed) return mayUpload ? "upload" : "none";
  if (mayUpload && values.uploadAt !== null && now - values.uploadAt >= RESEND_AFTER_MS) return "upload";
  return values.contactAt === null || now - values.contactAt >= HEARTBEAT_AFTER_MS ? "heartbeat" : "none";
}

/** How long a Lernplan change applied since the last upload waits for the server's minute; null when it doesn't wait on that. */
export function spacingLeft(values: ConnectorValues, now: number): number | null {
  if (values.appliedAt === null || values.uploadAt === null) return null;
  const left = values.uploadAt + SERVER_SPACING_MS - now;
  return left > 0 ? left : null;
}

/** The values after an upload the server took. */
export function afterUpload(values: ConnectorValues, now: number, today: IsoDate, hash: string): ConnectorValues {
  return {
    ...values,
    uploadAt: now,
    uploadHash: hash,
    uploads: values.uploadDay === today ? values.uploads + 1 : 1,
    uploadDay: today,
    contactAt: now,
    waitUntil: null,
    problem: null,
    // The upload carried what was applied before it was built; one applied while it was on the way waits for the next contact.
    appliedAt: null,
  };
}

/**
 * What the content hash covers: the snapshot without when it was built and when the app last refreshed, so a refresh that found
 * nothing new is a heartbeat, not an upload.
 */
export const hashedContent = (snapshot: AgentSnapshot): string =>
  JSON.stringify({ ...snapshot, builtAt: 0, status: { ...snapshot.status, lastRefreshAt: 0 } });
