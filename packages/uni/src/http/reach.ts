/**
 * Whether ILIAS answers from where the device is, asked before the student types a password: outside the university network a
 * sign-in can only fail, and only after a long wait. One GET of a tiny file, without a login, a cookie, a form or a second try. Any answer
 * counts, an error page or a redirect too, and none is followed.
 *
 * Silence reads as "outside", because that is how the university closes ILIAS since 13.11.2026 (`timeoutProbe.ts`), and a
 * connection that fails at once as "offline". The two can't be told apart for certain without asking a second host, which this
 * question leaves out on purpose: so `session` must have no probe, or its timeout would ask the university's website as well.
 */
import { ILIAS_REACH_URL, LIMITS } from "../config";
import { isUniError } from "../errors";
import type { Session } from "./session";

export type IliasReach = "open" | "outside" | "offline";

export async function askIliasReach(session: Session): Promise<IliasReach> {
  try {
    await session.fetchPage({
      url: ILIAS_REACH_URL,
      redirect: "manual",
      anonymous: true,
      maxBytes: LIMITS.probeMaxBytes,
      timeoutMs: LIMITS.reachTimeoutMs,
    });
  } catch (error) {
    if (!isUniError(error)) throw error;
    if (error.kind === "network") return "offline";
    if (error.kind === "timeout" && error.status === null) return "outside";
    // Too large or cut short: ILIAS answered.
  }
  return "open";
}
