/**
 * Tells "offline" from "outside the university network". Since 13.11.2026 the university lets connections from outside its
 * network reach ILIAS and Alma only through eduVPN: they time out without any answer, while its website, the IdP and mail still
 * answer. So after such a timeout one GET of a tiny file on the website (`UNI_WEB_PROBE_URL`) decides: it answers, and ILIAS and
 * Alma need eduVPN here; it fails too, and the device is offline.
 *
 * The probe goes through a `uni-web` session: the host allowlist and a throttle of its own, no cookies sent or kept, no redirect
 * followed, no form, no credentials. It runs only when a session with this probe met a timeout without an answer, never on its
 * own. Requests that time out together share one probe, and an answer is reused for `PROBE_REUSE_MS`, so a refresh whose steps all
 * time out asks once. A failed probe is not reused: the next timeout asks again (a probe that can't get out loads nothing).
 */
import type { Clock } from "@studium-autopilot/core";
import { LIMITS, UNI_WEB_PROBE_URL } from "../config";
import { isUniError } from "../errors";
import type { Session } from "./session";

/** Long enough for one refresh, whose ILIAS and Alma steps time out one after the other (60 s each). */
export const PROBE_REUSE_MS = 5 * 60_000;

export interface TimeoutProbe {
  /** Whether the university's website answers; asked only after an ILIAS or Alma request got no answer within its limit. */
  websiteAnswers(): Promise<boolean>;
}

export function createTimeoutProbe(deps: { session: Session; clock: Clock }): TimeoutProbe {
  if (deps.session.service !== "uni-web")
    throw new Error("createTimeoutProbe: needs a session of the university's website");
  let answeredAt: number | null = null;
  let running: Promise<boolean> | null = null;

  const probe = async (): Promise<boolean> => {
    try {
      await deps.session.fetchPage({
        url: UNI_WEB_PROBE_URL,
        redirect: "manual",
        maxBytes: LIMITS.probeMaxBytes,
        timeoutMs: LIMITS.probeTimeoutMs,
      });
    } catch (error) {
      // Too large still means the server answered; anything else (no connection, its own timeout) means it didn't.
      if (!isUniError(error) || error.kind !== "too-large") return false;
    }
    answeredAt = deps.clock.now();
    return true;
  };

  return {
    websiteAnswers() {
      if (answeredAt !== null && deps.clock.now() - answeredAt < PROBE_REUSE_MS) return Promise.resolve(true);
      running ??= probe().finally(() => {
        running = null;
      });
      return running;
    },
  };
}
