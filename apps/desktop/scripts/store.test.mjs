import { describe, expect, it } from "vitest";
import { builderConfig, FUSES } from "./installer.mjs";
import {
  identityProblems,
  MIN_VERSION,
  PARTNER_CENTER_FIELDS,
  PLACEHOLDER_IDENTITY,
  placeholdersLeft,
  publisherId,
  storeConfig,
  storePackageName,
  storeVersion,
} from "./store.mjs";
import { STORE_IDENTITY } from "./storeIdentity.mjs";

/** An identity of the shape Partner Center gives, invented. */
const invented = () => {
  const identityName = "12345PhilipWalter.StudiumAutopilot";
  const publisher = "CN=1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D";
  return { identityName, publisher, publisherDisplayName: "Philip Walter", packageFamilyName: `${identityName}_${publisherId(publisher)}`, storeId: "9N1A2B3C4D5E", reservedName: "Studium Autopilot" };
};

describe("the Store identity (storeIdentity.mjs)", () => {
  it("has Partner Center's five values and the reserved name, each of their shape and belonging together", () => {
    expect(Object.keys(STORE_IDENTITY).sort()).toEqual([...PARTNER_CENTER_FIELDS, "reservedName"].sort());
    expect(identityProblems(STORE_IDENTITY)).toEqual([]);
  });

  it("counts a value as a placeholder only while it is the placeholder", () => {
    expect(placeholdersLeft({ ...PLACEHOLDER_IDENTITY, reservedName: "Studium Autopilot" })).toEqual(PARTNER_CENTER_FIELDS);
    expect(placeholdersLeft(invented())).toEqual([]);
    expect(placeholdersLeft({ ...invented(), storeId: PLACEHOLDER_IDENTITY.storeId })).toEqual(["storeId"]);
    expect(identityProblems({ ...PLACEHOLDER_IDENTITY, reservedName: "Studium Autopilot" })).toEqual([]);
  });
});

describe("identityProblems", () => {
  it("passes an identity of Partner Center's shape", () => {
    expect(identityProblems(invented())).toEqual([]);
  });

  it("passes an identity name without the account's number in front, as some Store packages have", () => {
    const { publisher } = invented();
    expect(identityProblems({ ...invented(), identityName: "ngrok.ngrok", packageFamilyName: `ngrok.ngrok_${publisherId(publisher)}` })).toEqual([]);
  });

  it("derives the family name's publisher id as Windows does", () => {
    // Microsoft's own publisher, whose id every inbox app's family name carries (`Microsoft.WindowsCalculator_8wekyb3d8bbwe`).
    expect(publisherId("CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US")).toBe("8wekyb3d8bbwe");
  });

  it("names each value that doesn't fit", () => {
    const wrong = { identityName: "Philip Walter/Studium Autopilot", publisher: "CN=Philip Walter", publisherDisplayName: " ", packageFamilyName: "x", storeId: "9abc", reservedName: "" };
    expect(identityProblems(wrong)).toEqual([
      expect.stringMatching(/^identityName/),
      expect.stringMatching(/^publisher "CN=Philip Walter" isn't CN=<GUID>/),
      "publisherDisplayName is empty",
      expect.stringMatching(/^storeId/),
      "reservedName is empty",
    ]);
  });

  it("refuses a family name that doesn't belong to the identity name and publisher, as a value copied from another app would", () => {
    const other = { ...invented(), packageFamilyName: `12345PhilipWalter.StudiumAutopilot_${publisherId("CN=00000000-0000-0000-0000-000000000001")}` };
    expect(identityProblems(other)).toEqual([expect.stringMatching(/^packageFamilyName .* isn't 12345PhilipWalter\.StudiumAutopilot_/)]);
    expect(identityProblems({ ...invented(), identityName: "12345PhilipWalter.Other" })).toEqual([expect.stringMatching(/^packageFamilyName/)]);
  });
});

describe("storeVersion", () => {
  it("is the app's version with the revision the Store reserves left 0", () => {
    expect(storeVersion("1.0.1")).toBe("1.0.1.0");
    expect(storeVersion("2.13.65535")).toBe("2.13.65535.0");
  });

  it("refuses what the Store doesn't take", () => {
    for (const version of ["0.9.0", "1.0", "1.0.1.2", "1.0.65536", "1.01.0", "1.0.x"]) expect(() => storeVersion(version), version).toThrow(/the Store needs/);
  });
});

describe("storeConfig", () => {
  const args = { version: "1.0.1", commit: "abc1234567", icon: "icon.png", output: "out", assets: "assets", identity: invented(), placeholder: false, backgroundColor: "#2864bc" };
  const config = storeConfig(args);

  it("is the installer's release, the same files, fuses and icon, as an x64 AppX without NSIS", () => {
    const installer = builderConfig({ version: "1.0.1", commit: "abc1234567", icon: "icon.png", include: "installer.nsh", output: "out" });
    expect(config.win.target).toEqual([{ target: "appx", arch: ["x64"] }]);
    expect(config.nsis).toBeUndefined();
    expect(config.files).toEqual(installer.files);
    expect(config.electronFuses).toBe(FUSES);
    expect(config.extraMetadata).toEqual({ ...installer.extraMetadata, description: "Skripte, Fristen, Karteikarten" });
    expect(config.win.icon).toBe("icon.png");
    expect(config.directories).toEqual({ output: "out", buildResources: "assets" });
    const { nsis: _nsis, win: _win, directories: _directories, extraMetadata: _metadata, ...rest } = installer;
    const { appx: _appx, win: _storeWin, directories: _storeDirectories, extraMetadata: _storeMetadata, ...storeRest } = config;
    expect(storeRest).toEqual(rest);
  });

  it("has no update source", () => {
    expect(config.publish).toBeNull();
    expect(config.appx.electronUpdaterAware).toBe(false);
    expect(JSON.stringify(config)).not.toMatch(/update"|provider|feed/i);
  });

  it("carries the identity, the Application Id, German, Windows 10 2004 or later and only runFullTrust", () => {
    expect(config.appx).toMatchObject({
      identityName: "12345PhilipWalter.StudiumAutopilot",
      publisher: "CN=1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D",
      publisherDisplayName: "Philip Walter",
      displayName: "Studium Autopilot",
      applicationId: "StudiumAutopilot",
      languages: ["de-DE"],
      minVersion: MIN_VERSION,
      capabilities: ["runFullTrust"],
      setBuildNumber: false,
      addAutoLaunchExtension: false,
      showNameOnTiles: false,
      backgroundColor: "#2864bc",
    });
    expect(MIN_VERSION).toBe("10.0.19041.0");
    expect(/^[A-Za-z][A-Za-z0-9]*$/.test(config.appx.applicationId)).toBe(true);
  });

  it("names a placeholder package so it can't be taken for one to submit", () => {
    expect(config.appx.artifactName).toBe("Studium-Autopilot-1.0.1-abc1234567.appx");
    expect(storeConfig({ ...args, placeholder: true }).appx.artifactName).toBe(storePackageName("1.0.1", "abc1234567", true));
    expect(storePackageName("1.0.1", "abc1234567", true)).toMatch(/placeholder-identity-not-for-submission\.appx$/);
  });

  it("gives electron-builder a list of its own each time, which it rewrites", () => {
    storeConfig(args).files.fill(null);
    expect(storeConfig(args).files).toContain("dist/main.cjs");
  });
});
