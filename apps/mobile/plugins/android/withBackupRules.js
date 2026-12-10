/**
 * The app's own Android backup rules (docs/app-data.md › Android's backup): Google's backup and a device transfer take the
 * student's database and nothing else, and Google's backup only where it is end-to-end encrypted (Philip, 05.12.: "encrypted
 * only", a phone with a screen lock). Not the search index (rebuilt from the PDFs), not SQLite's `-shm` (rebuilt from the log),
 * no shared preferences (expo-secure-store's sealed values, whose key stays in the device's Keystore, and expo's record of which
 * permissions it asked for), not the device marker (`no_backup`, never backed up), no cache. With an `<include>` only the
 * included files go. The downloaded documents are in the folder the student picked, shared storage outside the app's backup.
 *
 * Both syntaxes say the same: `dataExtractionRules` for Android 12 and later, `fullBackupContent` for 11 and earlier, where
 * `requireFlags` (Android 9) asks for client-side encryption or a device transfer; Android 7 and 8 know no such flag, so there
 * nothing goes (`xml/`, with `xml-v28/` for 9 to 11). expo-secure-store's own rules are off (`configureAndroidBackup: false`).
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { mkdirSync, writeFileSync } = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { join } = require("node:path");

/** expo-sqlite's folder in the app's files (`filesDir/SQLite`) and the database with its write-ahead log (`data/expoDb.ts`). */
const FILES = ["SQLite/studium-autopilot.db", "SQLite/studium-autopilot.db-wal"];

const FULL_BACKUP = "sa_backup_rules";
const EXTRACTION = "sa_data_extraction_rules";

const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Written by apps/mobile/plugins/android/withBackupRules.js at prebuild. -->\n';

const includes = (indent, flags) =>
  FILES.map((path) => `${indent}<include domain="file" path="${path}"${flags ? ` requireFlags="${flags}"` : ""}/>`).join("\n");

/** The rules files by their place under `res/`. */
function backupRules() {
  return {
    [`xml/${EXTRACTION}.xml`]: `${HEAD}<data-extraction-rules>
  <cloud-backup disableIfNoEncryptionCapabilities="true">
${includes("    ")}
  </cloud-backup>
  <device-transfer>
${includes("    ")}
  </device-transfer>
</data-extraction-rules>
`,
    // Android 9 to 11: each file once for an encrypted backup and once for a device transfer (a flag set asks for all its flags).
    [`xml-v28/${FULL_BACKUP}.xml`]: `${HEAD}<full-backup-content>
${includes("  ", "clientSideEncryption")}
${includes("  ", "deviceToDeviceTransfer")}
</full-backup-content>
`,
    // Android 7 and 8 can't ask for encryption: an include of a path the app never writes keeps everything out (without any
    // include, everything would go).
    [`xml/${FULL_BACKUP}.xml`]: `${HEAD}<full-backup-content>
  <include domain="file" path="no-backup-before-android-9"/>
</full-backup-content>
`,
  };
}

function withBackupRules(config) {
  const withManifest = withAndroidManifest(config, (config) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    application.$["android:allowBackup"] = "true";
    application.$["android:fullBackupContent"] = `@xml/${FULL_BACKUP}`;
    application.$["android:dataExtractionRules"] = `@xml/${EXTRACTION}`;
    return config;
  });
  return withDangerousMod(withManifest, [
    "android",
    (config) => {
      const res = join(config.modRequest.platformProjectRoot, "app", "src", "main", "res");
      for (const [path, contents] of Object.entries(backupRules())) {
        mkdirSync(join(res, path, ".."), { recursive: true });
        writeFileSync(join(res, path), contents);
      }
      return config;
    },
  ]);
}

module.exports = withBackupRules;
module.exports.backupRules = backupRules;
