/** The mirror's part of the snapshot (`state/mirror.ts`); `snapshot.ts` memoises it on its inputs. */
import type { MirrorSnapshot } from "../../state/mirror";
import { NO_MIRROR, type MirrorValues } from "./values";

export function mirrorView(values: MirrorValues, available: boolean, pushing: boolean, demo: boolean): MirrorSnapshot {
  return {
    available,
    setUp: values.consentedAt !== null && values.address !== null,
    on: values.on,
    address: values.address,
    user: values.user,
    files: values.files,
    total: values.total,
    completeAt: values.completeAt,
    contactAt: values.contactAt,
    problem: values.problem,
    pushing,
    paused: demo,
  };
}

/** Before the store is loaded. */
export const NO_MIRROR_VIEW = mirrorView(NO_MIRROR, false, false, false);
