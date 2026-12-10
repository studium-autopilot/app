import { describe, expect, it } from "vitest";
import licenses from "../../../assets/licenses.json";
import { joinLicences, licenceText, shownLicences } from "./licenceList";
import { MAVEN_LICENCES } from "./mavenLicences";
import { MAVEN_LICENCES as ANDROID_MAVEN } from "./mavenLicences.android";

const names = (desktop: boolean) => shownLicences(licenses.packages, desktop).map((row) => row.name);

describe("Lizenzen", () => {
  it("lists Electron and Chromium in the Windows app, which ships them", () => {
    expect(names(true)).toEqual(expect.arrayContaining(["Studium Autopilot", "Electron", "Chromium"]));
  });

  it("leaves them out on iOS and Android, which don't", () => {
    expect(names(false)).toContain("Studium Autopilot");
    expect(names(false)).not.toContain("Electron");
    expect(names(false)).not.toContain("Chromium");
    expect(names(true).length - names(false).length).toBe(2);
  });
});

describe("Android's Maven libraries", () => {
  const list = { packages: [{ name: "a", version: "1", license: "MIT", text: 1 }], texts: ["own", "mit"] };
  const maven = { packages: [{ name: "g:b", version: "2", license: "Apache-2.0", text: [0, 1, 2] }], texts: ["apache", "NOTICE", "notice"] };

  it("follow the app's list, their parts numbered after its texts and joined with a blank line", () => {
    const joined = joinLicences(list, maven);
    expect(joined.packages.map((row) => [row.name, licenceText(joined, row)])).toEqual([
      ["a", "mit"],
      ["g:b", "apache\n\nNOTICE\n\nnotice"],
    ]);
  });

  it("are only in Android's bundle: iOS and the Windows app show their list as before", () => {
    expect(MAVEN_LICENCES).toBeNull();
    expect(joinLicences(licenses, MAVEN_LICENCES)).toBe(licenses);
  });

  it("on Android open with their licence and an Apache NOTICE, after every row of the app's list", () => {
    const joined = joinLicences(licenses, ANDROID_MAVEN);
    expect(joined.packages.slice(0, licenses.packages.length)).toEqual(licenses.packages);
    const commonsIo = joined.packages.find((row) => row.name === "commons-io:commons-io");
    expect(commonsIo && licenceText(joined, commonsIo)).toMatch(/^Apache License[\s\S]*TERMS AND CONDITIONS[\s\S]*META-INF\/NOTICE\.txt\n\nApache Commons IO/);
  });
});
