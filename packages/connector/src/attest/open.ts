/**
 * The `open` kind (docs/relay.md › Creating a space, docs/connector.md › Linking without an attestation): a proof of work over the
 * gate's client data (`work.ts`), for a device that has no attestation: Windows, a Mac, the Simulator, an Android without a usable
 * hardware key. It proves no genuine install, so it is never an entry of the Worker's attestation registry, whose kinds both gates
 * take and whose spaces are `attested`: each gate takes it behind its own switch and pool (`SYNC_OPEN` for spaces, `LINK_OPEN` for
 * links), and a space made with it is `open`, limited until an attested device joins.
 */
import { UNREADABLE, type Attester } from "./attester";
import {
  expectedTries,
  noncesOf,
  OPEN_KIND,
  WORK_TRIES,
  workDone,
  workTermsOf,
  type WorkHashing,
  type WorkTerms,
} from "./work";

/** An attester of kind `open` under `terms`, which it also names to the device in a challenge's answer (`terms.work`). */
export function openAttester(platform: WorkHashing, terms: WorkTerms): Attester {
  return {
    kind: OPEN_KIND,
    terms: { work: terms },
    async verify(proof, clientData) {
      const nonces = noncesOf(proof.work, terms.parts);
      if (nonces === null) return { ok: false, reason: UNREADABLE };
      return (await workDone(platform, clientData, terms, nonces)) ? { ok: true } : { ok: false, reason: "short" };
    },
  };
}

/**
 * A switch of the `open` kind as the Worker reads it: `<bits>` or `<bits>x<parts>` (`15x8`), within `WORK_LIMITS` and asking
 * `WORK_TRIES`; unset is off, anything else malformed (off, and the Worker says so): a work that is free or that a phone can't
 * finish within its challenge is never on.
 */
export function openSwitch(
  text: string | undefined,
): { kind: "off" } | { kind: "on"; terms: WorkTerms } | { kind: "invalid" } {
  if (text === undefined || text === "") return { kind: "off" };
  const match = /^([1-9]\d?)(?:x([1-9]\d?))?$/.exec(text);
  const terms = match
    ? workTermsOf({ bits: Number(match[1]), parts: match[2] === undefined ? DEFAULT_PARTS : Number(match[2]) })
    : null;
  return terms && expectedTries(terms) >= WORK_TRIES.min ? { kind: "on", terms } : { kind: "invalid" };
}

/** Parts when a switch names only the bits. */
export const DEFAULT_PARTS = 8;
