/**
 * One more try for a request whose connection broke off (a phone changing from Wi-Fi to mobile data, a lift, a crowded hall): one
 * lost transfer used to end the whole run as offline, with every other file still to come. Only for a run that has reached ILIAS
 * already: a device without a connection fails at its first page and ends at once. A timeout, a refusal and an abort are answers,
 * not accidents, and are never repeated; every try goes through the throttle like any request.
 */
import { isUniError } from "../errors";
import type { Sleep } from "../http/throttle";

const WAITS_MS: readonly number[] = [1_000, 4_000];

export interface AgainDeps {
  /** Absent: nothing is tried again (tests that count requests). */
  sleep?: Sleep;
  /** The run reached ILIAS, and nothing has ended it. */
  worthIt(): boolean;
}

export async function again<T>(deps: AgainDeps, work: () => Promise<T>): Promise<T> {
  for (const wait of WAITS_MS) {
    try {
      return await work();
    } catch (error) {
      if (!deps.sleep || !isUniError(error) || error.kind !== "network" || !deps.worthIt()) throw error;
      await deps.sleep(wait);
      if (!deps.worthIt()) throw error;
    }
  }
  return work();
}
