/**
 * What the Microsoft Store package is (docs/desktop.md), as plain data for `dist-store.mjs` and its
 * tests: the release `installer.mjs` describes, packed as an AppX for the Store instead of an NSIS installer. The Store re-signs,
 * hosts and updates it, so it carries no signature, no update source and no installer script of ours.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { builderConfig } from "./installer.mjs";
import { HELPERS, withPackageExtensions } from "./storeExtensions.mjs";

/**
 * The placeholder identity: what `storeIdentity.mjs` holds until Philip sends Partner Center's values, and the identity a
 * `--placeholder-identity` build always uses, so such a package never carries the real one.
 */
export const PLACEHOLDER_IDENTITY = Object.freeze({
  identityName: "00000Platzhalter.StudiumAutopilot",
  publisher: "CN=00000000-0000-0000-0000-000000000000",
  publisherDisplayName: "Platzhalter",
  packageFamilyName: "00000Platzhalter.StudiumAutopilot_m8z88z54g2w36",
  storeId: "9PLATZHALTER",
});

/** The five values Partner Center gives (research step 8); `reservedName` is the name Philip reserves (step 7). */
export const PARTNER_CENTER_FIELDS = [
  "identityName",
  "publisher",
  "publisherDisplayName",
  "packageFamilyName",
  "storeId",
];

/** The fields of `identity` that still hold the placeholder. */
export const placeholdersLeft = (identity) =>
  PARTNER_CENTER_FIELDS.filter((field) => identity[field] === PLACEHOLDER_IDENTITY[field]);

/**
 * The publisher id in a package family name (`<Name>_<id>`), as Windows derives it: the first 8 bytes of the SHA-256 of the
 * publisher in UTF-16LE, with one zero bit appended, as 13 characters of Crockford's base32 in lower case.
 */
export function publisherId(publisher) {
  const digest = createHash("sha256").update(Buffer.from(publisher, "utf16le")).digest();
  const bits = [...digest.subarray(0, 8)].map((byte) => byte.toString(2).padStart(8, "0")).join("") + "0";
  const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
  return Array.from({ length: 13 }, (_, i) => alphabet[parseInt(bits.slice(i * 5, i * 5 + 5), 2)]).join("");
}

const GUID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;

/**
 * What is wrong with an identity, as sentences; none when its values have Partner Center's shapes and belong together (the family
 * name is the identity name's with the publisher's id). Placeholders pass: they have the same shapes.
 */
export function identityProblems(identity) {
  const problems = [];
  const { identityName, publisher, publisherDisplayName, packageFamilyName, storeId, reservedName } = identity;
  // makeappx takes 3 to 50 letters, digits, dots and dashes. Partner Center's names are <publisher>.<app>, often but not always
  // after the account's number (`ngrok.ngrok`, `OpenAI.Codex`); the family name below ties the name to the publisher.
  if (!/^[A-Za-z0-9-]+\.[A-Za-z0-9.-]+$/.test(identityName ?? "") || identityName.length > 50) {
    problems.push(
      `identityName ${JSON.stringify(identityName)} isn't <publisher>.<app>, at most 50 letters, digits, dots or dashes`,
    );
  }
  const publisherFits = GUID.test(/^CN=(.+)$/.exec(publisher ?? "")?.[1] ?? "");
  if (!publisherFits) problems.push(`publisher ${JSON.stringify(publisher)} isn't CN=<GUID>`);
  if (!publisherDisplayName?.trim()) problems.push("publisherDisplayName is empty");
  // The family name is checked against a publisher of the right shape only: otherwise that problem says it.
  if (publisherFits && packageFamilyName !== `${identityName}_${publisherId(publisher)}`) {
    problems.push(
      `packageFamilyName ${JSON.stringify(packageFamilyName)} isn't ${identityName}_${publisherId(publisher)}, which the identity name and publisher give`,
    );
  }
  if (!/^9[A-Z0-9]{11}$/.test(storeId ?? ""))
    problems.push(`storeId ${JSON.stringify(storeId)} isn't 9 and eleven capital letters or digits`);
  if (!reservedName?.trim()) problems.push("reservedName is empty");
  return problems;
}

/**
 * The package's version (research § 2): the iPhone app's `x.y.z` with the revision 0, which the Store reserves. The Store wants
 * every submission higher than the last, so a Windows release needs an app version no Store submission has had: raise `version`
 * in `apps/mobile/app.config.ts` (it isn't part of the native fingerprint, so no new iPhone binary follows).
 */
export function storeVersion(version) {
  const parts = version.split(".");
  if (
    parts.length !== 3 ||
    parts.some((part) => !/^(0|[1-9]\d*)$/.test(part) || Number(part) > 65535) ||
    parts[0] === "0"
  ) {
    throw new Error(
      `version ${JSON.stringify(version)}: the Store needs x.y.z with x at least 1 and each part at most 65535`,
    );
  }
  return `${version}.0`;
}

/** The package's file name; a placeholder build says so, so it can't be taken for one to submit. */
export const storePackageName = (version, commit, placeholder) =>
  `Studium-Autopilot-${version}-${commit}${placeholder ? "-placeholder-identity-not-for-submission" : ""}.appx`;

/** The Application Id in the manifest: letters and digits, starting with a letter (unlike the identity name). */
export const APPLICATION_ID = "StudiumAutopilot";
/**
 * The app's description in the manifest, which Windows shows with the app: the App Store's subtitle, German and naming no
 * university, instead of package.json's description for developers.
 */
export const STORE_DESCRIPTION = "Skripte, Fristen, Karteikarten";
/**
 * Windows 10 2004 and later. Electron 45 runs on Windows 10 and 11; from 1903 on, Windows redirects a packaged app's new AppData
 * files the same way on every supported version (research § 3), and older Windows 10 versions get no updates any more.
 */
export const MIN_VERSION = "10.0.19041.0";
/** Windows 11 24H2, the newest Windows the package is tried on. */
export const MAX_VERSION_TESTED = "10.0.26100.0";

/**
 * electron-builder's configuration for the Store package: the installer's (`installer.mjs`: the same packed files, fuses, icon, no
 * `publish`, x64) with an `appx` target instead of NSIS. `assets` is the folder holding `appx/` with the tile images
 * (`tiles.mjs`), so electron-builder adds none of its default images, which the Store rejects (policy 10.1.1). `extensions` is the
 * file holding the manifest's extensions (`storeExtensions.mjs`), whose programs go beside the app's.
 */
export function storeConfig({
  version,
  commit,
  icon,
  output,
  assets,
  extensions,
  identity,
  placeholder,
  backgroundColor,
}) {
  const release = builderConfig({ version, commit, icon, include: null, output });
  delete release.nsis;
  return {
    ...release,
    extraMetadata: { ...release.extraMetadata, description: STORE_DESCRIPTION },
    directories: { output, buildResources: assets },
    extraFiles: [...release.extraFiles, ...HELPERS],
    appxManifestCreated: (file) => writeFileSync(file, withPackageExtensions(readFileSync(file, "utf8")), "utf8"),
    win: { ...release.win, target: [{ target: "appx", arch: ["x64"] }] },
    appx: {
      identityName: identity.identityName,
      publisher: identity.publisher,
      publisherDisplayName: identity.publisherDisplayName,
      displayName: identity.reservedName,
      applicationId: APPLICATION_ID,
      languages: ["de-DE"],
      backgroundColor,
      showNameOnTiles: false,
      minVersion: MIN_VERSION,
      maxVersionTested: MAX_VERSION_TESTED,
      // electron-builder always adds runFullTrust, which an Electron app needs; nothing else.
      capabilities: ["runFullTrust"],
      // The fourth part stays 0: the Store reserves it.
      setBuildNumber: false,
      addAutoLaunchExtension: false,
      customExtensionsPath: extensions,
      electronUpdaterAware: false,
      artifactName: storePackageName(version, commit, placeholder),
    },
  };
}
