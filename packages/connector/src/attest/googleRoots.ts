/**
 * The keys Android key attestation is pinned to, each as base64url of a SHA-256. Google's hardware attestation roots, by their
 * SubjectPublicKeyInfo, not by certificate: Google tells verifiers to trust a chain whose root "contains this public key"
 * (developer.android.com › Verify hardware-backed key pairs with key attestation, "Last updated 2026-11-19", read 04.12.2026),
 * and its RSA root was issued four times over one key (the 2016 certificate expired on 24.05.2026 yet still ends old factory
 * chains). Source: https://android.googleapis.com/attestation/root, fetched 04.12.2026. A new root means a deploy: the status
 * cron compares that file's keys with these and mails `attest_roots_changed` when they differ, and never trusts one by itself.
 */
import { base64url } from "../bytes";
import type { Platform } from "../crypto";
import { parseCertificate, pemsToDer } from "./certificate";

/** Google's RSA-4096 root key, `serialNumber=f92009e853b6b045`, which ends factory chains (`androidKey.ts`'s expiry rule). */
export const GOOGLE_RSA_ROOT_KEY = "_rLqdVHuMW7Uu0Q8gpO4hNv96kC2A-4-T0qJfkWA-64";
const GOOGLE_EC_ROOT_KEY = "PuRFEqGvK-s5yIlJDGDqP4LkP11aVTL1q5QZ9nbNB-w";

/** RSA-4096 `serialNumber=f92009e853b6b045` (to 15.03.2042), and P-384 `CN=Key Attestation CA1` (to 15.07.2035, RKP from 01.02.2026). */
export const GOOGLE_ROOT_KEYS: ReadonlySet<string> = new Set([GOOGLE_RSA_ROOT_KEY, GOOGLE_EC_ROOT_KEY]);

/**
 * The serials Google's root certificates over each pinned key carry (`serialHex`'s form): a chain's root is trusted by its key, so
 * its own certificate is anyone's to write, serial included, and the status list is checked against these as well. Read from
 * Google's root file and the real chains in `fixtures/android` (04.12.2026: the RSA key's 2016, 2019 and 2022 certificates).
 */
export const GOOGLE_ROOT_SERIALS: ReadonlyMap<string, readonly string[]> = new Map([
  [GOOGLE_RSA_ROOT_KEY, ["e8fa196314d2fa18", "d50ff25ba3f2d6b3", "f1c172a699eaf51d"]],
  [GOOGLE_EC_ROOT_KEY, ["84a9d0297b0eb58ae7ff0e80de760605"]],
]);

/**
 * AOSP's software attestation roots (`keymaster_soft_attestation_keys.xml`, EC and RSA; their private keys are in the AOSP
 * source), where emulators and devices without secure hardware end their chains: named only so the refusal says `root-software`.
 */
export const SOFTWARE_ROOT_KEYS: ReadonlySet<string> = new Set([
  "1RAMeULvLoMQ3DDvgnKWgM9I1pBzXD9oF5ozx8Nw8oY",
  "8sR0b1RZRsEA5yKX-PlGNE1wUvA6L2lCIfnIk7Dm9xE",
]);

/**
 * GrapheneOS's official verified boot keys, Pixel 6 to Pixel 10a, from grapheneos.org › Attestation compatibility guide (read
 * 04.12.2026): a locked device that boots one reports `SelfSigned`, which the gate accepts for these keys only. Each is the first
 * 12 bytes of the key's SHA-256: matching 96 bits takes a forger 2^96 keys, and the list stays small in the bundle. A new device
 * is added here with the page's date.
 */
export const SELF_SIGNED_BOOT_KEYS: ReadonlySet<string> = new Set(
  "2Ph50QQZ7dyfzaYo VaLUQQPlbV7GVJY5 FB1_wyr3lYpBbyZh To7o9xd1QFIZjKbS P3QV6ib131sU6m0V BQjeRO4Av7SezjLE r00sbmK-D-xU8Ccb VdPCMj25G7kfINON 9ynKuGHaG4P9-rQC nmqPPg12GngBefk6 CWuL1tRFJ6JKwVZL iW2y0J2E4da7dHAC zXR5ZTqoggj58DA0 7gyd_vb1WoeFOLDb lN8TbmxqoI3CZYCv UI113qEMXLw-djIm vBwN2VZkYEOCu4iE Pv5Tkr46w4r7iU0T CMhgNQqWAGktEMhR Q5t2Uk2UxAZSzhvw 8KiQN10UBeYuv9h-".split(
    " ",
  ),
);

/** base64url of SHA-256 of `bytes`, as the pins above are written. */
export const pinOf = async (platform: Platform, bytes: Uint8Array) => base64url(await platform.crypto.sha256(bytes));

/**
 * Whether the root file (`/attestation/root`: a JSON array of PEM certificates) names another set of keys than the pinned ones;
 * null for a body that isn't that file.
 */
export async function rootsDiffer(platform: Platform, json: string): Promise<boolean | null> {
  try {
    // The cron caps the body at 64 KB; an entry that isn't a string throws in `pemsToDer`.
    const pems = JSON.parse(json) as unknown;
    if (!Array.isArray(pems)) return null;
    const keys = new Set(
      await Promise.all(
        pems.flatMap((pem: string) => pemsToDer(pem)).map((der) => pinOf(platform, parseCertificate(der).key.spki)),
      ),
    );
    return keys.size === 0
      ? null
      : keys.size !== GOOGLE_ROOT_KEYS.size || [...keys].some((key) => !GOOGLE_ROOT_KEYS.has(key));
  } catch {
    return null;
  }
}
