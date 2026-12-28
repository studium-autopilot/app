/**
 * What the two packs the app uploads beside the snapshot share (docs/connector.md): the documents' text (`documentText.ts`) and the
 * cards (`cardPack.ts`). Each goes when its content changed since the last one the server took, within the app's own spacing and
 * daily cap, which stay below the server's; and each keeps what the server answered for the Daten line.
 */
import type { Call } from "@studium-autopilot/connector/client";
import type { IsoDate } from "@studium-autopilot/core";
import type { PackValues } from "../../data/deviceRepo";

export interface PackLimits {
  every: number;
  perDay: number;
}

export const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Whether a pack is due: changed since the last the server took, and within the app's spacing, its cap and the server's wait. */
export function packDue(values: PackValues, hash: string, now: number, today: string, limits: PackLimits): boolean {
  if (values.hash === hash) return false;
  if (values.waitUntil !== null && now < values.waitUntil) return false;
  if (values.sentAt !== null && now - values.sentAt < limits.every) return false;
  return !(values.day === today && values.uploads >= limits.perDay);
}

/** What the server's answer to a pack changes in its values; `gone`: the link is. `off`: the error of a server that keeps none. */
export function afterPack(
  values: PackValues,
  answer: Call<{ at: number }>,
  { hash, now, today, off }: { hash: string; now: number; today: IsoDate; off: string },
): Partial<PackValues> | "gone" {
  const counted = { day: today, uploads: (values.day === today ? values.uploads : 0) + 1 };
  switch (answer.kind) {
    case "ok":
      return { ...counted, hash, sentAt: now, at: answer.value.at, waitUntil: null, problem: null };
    case "gone":
      return "gone";
    case "limited":
      return { waitUntil: now + answer.retryAfter * 1000 };
    case "offline":
      return { problem: "offline" };
    case "refused":
      // A server without storage for it yet, or without its route (the cards' 404): asked again in a day, not at every refresh.
      if ((answer.status === 503 && answer.error === off) || answer.status === 404)
        return { problem: "off", waitUntil: now + 86_400_000 };
      return { ...counted, problem: answer.status === 413 ? "too-large" : "server" };
  }
}
