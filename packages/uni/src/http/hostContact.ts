/**
 * When each host last answered, for how long a request may wait for its first answer. A host that hasn't answered lately gets
 * `LIMITS.firstAnswerTimeoutMs`: outside the university network ILIAS and Alma drop the connection without a word, a device on
 * Wi-Fi without internet does so for every host, and a student who pulled to refresh should learn that in seconds, not after the
 * minute a page may take. A host that answered within `LIMITS.contactFreshMs` is reachable, so its slow page gets the request's
 * whole limit: a sync on a struggling ILIAS is never cut short by this.
 *
 * Any answer counts (a status, even an error page or a redirect), as it arrives, and so do a body's bytes as they arrive
 * (`TransportRequest.onAnswer`); one per app, shared by every session, as the probe is. A video that takes ten minutes to download
 * keeps ILIAS reachable for the page requested beside it while its bytes come, and only `contactFreshMs` after they stop.
 */
import type { Clock } from "@studium-autopilot/core";
import { LIMITS } from "../config";

export interface HostContact {
  /** How long a request to `host` starting now may wait for its first answer, at most `limitMs` (the request's own limit). */
  answerLimitMs(host: string, limitMs: number): number;
  /** `host` answered now. */
  answered(host: string): void;
  /** From now on: a check whether `host` has answered since. */
  watch(host: string): () => boolean;
}

export function createHostContact(deps: { clock: Clock }): HostContact {
  const answeredAt = new Map<string, number>();
  /** How many answers each host gave, so a watch sees one that came after it began, whatever the clock says. */
  const answers = new Map<string, number>();
  const answered = (host: string) => {
    answeredAt.set(host, deps.clock.now());
    answers.set(host, (answers.get(host) ?? 0) + 1);
  };
  return {
    answerLimitMs(host, limitMs) {
      const at = answeredAt.get(host);
      const fresh = at !== undefined && deps.clock.now() - at < LIMITS.contactFreshMs;
      return fresh ? limitMs : Math.min(limitMs, LIMITS.firstAnswerTimeoutMs);
    },
    answered,
    watch(host) {
      const before = answers.get(host) ?? 0;
      return () => (answers.get(host) ?? 0) > before;
    },
  };
}
