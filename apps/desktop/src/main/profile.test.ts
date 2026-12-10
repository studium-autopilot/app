import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { profileOf } from "./profile";

const paths = {
  userData: "C:\\Users\\a\\AppData\\Roaming\\Studium Autopilot",
  documents: "C:\\Users\\a\\Documents",
  temp: "C:\\Users\\a\\AppData\\Local\\Temp",
};

describe("profileOf", () => {
  it("keeps opened mail attachments in Windows' temporary folder, outside the app data a Store package redirects", () => {
    const profile = profileOf(paths, null);
    expect(profile.attachments).toBe(join(paths.temp, "Studium Autopilot", "postfach"));
    for (const appData of [paths.userData, profile.tmp, profile.data]) expect(profile.attachments.startsWith(appData)).toBe(false);
    expect(profile.attachments.startsWith(profile.documents)).toBe(false);
  });

  it("runs in Windows' Documents, where a file dialog opens, never in the System32 a Store app starts in", () => {
    expect(profileOf(paths, null).workingFolder).toBe(paths.documents);
  });

  it("puts everything into a throwaway profile's folder, so none of the real folders is touched", () => {
    const profile = profileOf(paths, "D:\\probe");
    expect(profile).toEqual({
      userData: join("D:\\probe", "userData"),
      data: join("D:\\probe", "userData", "data"),
      tmp: join("D:\\probe", "userData", "tmp"),
      documents: join("D:\\probe", "Documents", "Studium Autopilot"),
      attachments: join("D:\\probe", "Temp", "Studium Autopilot", "postfach"),
      workingFolder: join("D:\\probe", "Documents"),
    });
  });
});
