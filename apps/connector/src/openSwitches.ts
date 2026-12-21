/**
 * The `open` kind's two switches (A039; docs/relay.md › Creating a space, docs/connector.md › Linking without an attestation):
 * a proof of work for a device without an attestation (`openAttester`). It is kept out of the attestation registry
 * (`attesters.ts`), whose kinds both gates take and whose spaces are `attested`: `SYNC_OPEN` lets it create sync spaces (class
 * `open`, a pool of its own, `relayMount.ts`), `LINK_OPEN` link an assistant (a cap a UTC day of its own, `OPEN_LINKS_PER_DAY`).
 * Each is `<bits>` or `<bits>x<parts>`, the work's terms, which go to the device with every challenge, so the work is tuned without
 * a build. Unset is off; set but malformed is off with its alert, as `APP_ATTEST_APP_ID`.
 */
import { openSwitch, type WorkTerms } from "@studium-autopilot/connector";

export interface OpenEnv {
  /** `<bits>[x<parts>]`: a device without an attestation creates a sync space through `open`; unset, off. */
  SYNC_OPEN?: string;
  /** `<bits>[x<parts>]`: a device without an attestation links an assistant through `open`; unset, off. */
  LINK_OPEN?: string;
}

export interface OpenSwitches {
  /** The work a space's creation takes; null, off. */
  space: WorkTerms | null;
  /** The work a link takes; null, off. */
  link: WorkTerms | null;
  /** The alerts of switches set but malformed (`sync_open_invalid`, `link_open_invalid`). */
  invalid: string[];
}

export function openSwitchesOf(env: OpenEnv): OpenSwitches {
  const space = openSwitch(env.SYNC_OPEN);
  const link = openSwitch(env.LINK_OPEN);
  return {
    space: space.kind === "on" ? space.terms : null,
    link: link.kind === "on" ? link.terms : null,
    invalid: [
      ...(space.kind === "invalid" ? ["sync_open_invalid"] : []),
      ...(link.kind === "invalid" ? ["link_open_invalid"] : []),
    ],
  };
}
