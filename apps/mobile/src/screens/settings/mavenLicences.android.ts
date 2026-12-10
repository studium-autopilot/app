import licenses from "../../../assets/licenses.android.json";
import type { LicenceList } from "./licenceList";

/**
 * The Maven libraries the Android release ships, with their licences and notices (`scripts/android-libraries.mjs`; the release
 * check refuses a build they no longer match). Only Android's bundle holds them.
 */
export const MAVEN_LICENCES: LicenceList | null = licenses;
