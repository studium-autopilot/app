/**
 * The Worker's one registry of attestation kinds (`attest/attester.ts`): each kind with its own switch, a variable the Worker
 * reads. The attesters whose switch is on go to both places that ask a device whether it is a genuine install: the link gate
 * (`createConnector`'s `attesters`) and the relay's space creation (`attestedGate`, `relayMount.ts`). So a new kind is one entry
 * here and nothing in either gate (`attesters.test.ts`). A switch set but malformed is off, and says so once per isolate (its
 * `invalid` alert, mailed), so a typo doesn't leave every student unable to link unseen. A kind may also depend on data that can
 * go stale (`android-key` on Google's status list): then it is on only while `usable` says so, and both gates see the same,
 * because they hold the same live list (`Switched`).
 */
import {
  androidKeyAttester,
  appAttester,
  appleAppAttest,
  googleAndroidKey,
  isProofKind,
  OPEN_KIND,
  statusUsable,
  type Attester,
  type Platform,
} from "@studium-autopilot/connector";
import { d1StatusSource } from "./attestStatus";
import type { D1Database } from "./d1Store";

export type SwitchReading =
  | { kind: "off" }
  /** `usable`: whether the kind may be used at `now`; absent, always while the switch is on. */
  | { kind: "on"; attester: Attester; usable?: (now: number) => Promise<boolean> }
  | { kind: "invalid"; alert: string };

export interface AttestationKind<E> {
  kind: string;
  /** The kind's switch as `env` sets it. */
  read(env: E, platform: Platform): SwitchReading;
}

/**
 * `app-attest` (iPhone, iPad): `APP_ATTEST_APP_ID`, `<team id>.<bundle id>`, production keys only. Not a secret: every IPA names
 * its team; a Worker secret all the same, so a deploy keeps it (docs/connector.md › App Attest › The switch). A lowercase team id,
 * a stray space or line break from the dashboard is `app_attest_invalid`.
 */
/** `<team id>.<bundle id>`: the app's App ID, as Apple's attestations and universal links name it. */
export const isAppId = (id: string): boolean => /^[A-Z0-9]{10}\.[A-Za-z0-9.-]{1,155}$/.test(id);

export const APP_ATTEST: AttestationKind<{ APP_ATTEST_APP_ID?: string }> = {
  kind: "app-attest",
  read(env, platform) {
    const id = env.APP_ATTEST_APP_ID ?? "";
    if (id === "") return { kind: "off" };
    if (!isAppId(id)) return { kind: "invalid", alert: "app_attest_invalid" };
    return { kind: "on", attester: appAttester(platform, appleAppAttest(id)) };
  },
};

const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
/** A SHA-256 in hex, either case, once colons are dropped: as apksigner prints it, or in Play Console's pairs between colons. */
const DIGEST = /^[0-9A-Fa-f]{64}$/;
const MAX_DIGESTS = 4;

/** `<package>:<sha256>[,<sha256>]` as the package name and the digests' bytes; null for anything else. */
export function androidKeyApp(text: string): { packageName: string; digests: Uint8Array[] } | null {
  const at = text.indexOf(":");
  const packageName = text.slice(0, at);
  const digests = text
    .slice(at + 1)
    .replace(/:/g, "")
    .split(",");
  if (
    at < 0 ||
    !PACKAGE.test(packageName) ||
    digests.length > MAX_DIGESTS ||
    !digests.every((digest) => DIGEST.test(digest))
  )
    return null;
  return {
    packageName,
    digests: digests.map((digest) => Uint8Array.from(digest.match(/../g)!, (pair) => parseInt(pair, 16))),
  };
}

/**
 * `android-key` (Android): `ANDROID_KEY_APP`, `<package>:<sha256 of the signing certificate>[,<sha256>]` (a second digest accepts
 * the next signing key before a rotation; Play App Signing's certificate is the one devices see). Malformed, it is
 * `android_key_invalid`. On, it is usable while Google's status list was checked within 14 days (`STATUS_OFF_MS`), as the
 * isolate's one read of `attest_status` says (`attestStatus.ts`). `roots`: Google's, or a test's own, whose chains it can make.
 */
export const androidKeyKind = (
  roots?: ReadonlySet<string>,
): AttestationKind<{ ANDROID_KEY_APP?: string; DB?: D1Database }> => ({
  kind: "android-key",
  read(env, platform) {
    const text = env.ANDROID_KEY_APP ?? "";
    if (text === "") return { kind: "off" };
    const app = androidKeyApp(text);
    if (app === null) return { kind: "invalid", alert: "android_key_invalid" };
    if (!env.DB) return { kind: "off" };
    const status = d1StatusSource(env.DB);
    return {
      kind: "on",
      attester: androidKeyAttester(
        platform,
        { ...googleAndroidKey(app.packageName, app.digests), ...(roots ? { roots } : {}) },
        status,
      ),
      usable: async (now) => statusUsable(await status.current(now), now),
    };
  },
});

export const ANDROID_KEY = androidKeyKind();

/**
 * `kinds`, checked: each a proof kind's form, none twice, none `invite` (the relay's own creation gate, which no kind may shadow)
 * and none `open`: a proof of work proves no genuine install, and an entry here would make `attested` spaces under one switch from
 * the attested pool; it has its own switches and pools (`openSwitches.ts`). Throws when the Worker is built wrong.
 */
export function checkedRegistry<E>(kinds: readonly AttestationKind<E>[]): readonly AttestationKind<E>[] {
  const seen = new Set<string>();
  for (const { kind } of kinds) {
    if (!isProofKind(kind) || kind === "invite" || kind === OPEN_KIND || seen.has(kind))
      throw new Error(`attestation registry: bad kind ${kind}`);
    seen.add(kind);
  }
  return kinds;
}

/** What `env` switches on. */
export interface Switched {
  /**
   * The attesters usable now, one array for the isolate's life, which both gates hold: `refresh` takes out a kind whose data went
   * stale and puts it back once it is fresh, so the link gate and space creation never disagree about a kind.
   */
  attesters: Attester[];
  /** The kinds whose switch is on, usable or not. */
  on: string[];
  /** The alerts of switches set but malformed. */
  invalid: string[];
  /** Brings `attesters` up to date at `now`, before a gate's request; asks only the kinds with a `usable`. */
  refresh(now: number): Promise<void>;
}

export function attestersOf<E>(registry: readonly AttestationKind<E>[], env: E, platform: Platform): Switched {
  const readings: { attester: Attester; usable?: (now: number) => Promise<boolean> }[] = [];
  const invalid: string[] = [];
  for (const entry of registry) {
    const reading = entry.read(env, platform);
    if (reading.kind === "on") readings.push(reading);
    if (reading.kind === "invalid") invalid.push(reading.alert);
  }
  // A kind with a `usable` is off until a refresh found it usable.
  const attesters = readings.filter((reading) => !reading.usable).map((reading) => reading.attester);
  return {
    attesters,
    on: readings.map((reading) => reading.attester.kind),
    invalid,
    async refresh(now) {
      // A kind whose data can't be read is off for now; it never holds back or fails the other kinds' answer.
      const usable = await Promise.all(
        readings.map((reading) => (reading.usable ? reading.usable(now).catch(() => false) : true)),
      );
      attesters.splice(
        0,
        attesters.length,
        ...readings.filter((_, index) => usable[index]).map((reading) => reading.attester),
      );
    },
  };
}
