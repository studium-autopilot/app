import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FOLDER_LOST_TEXT, folderPath, folderRow, folderSettingRow, NOT_LOCAL_TEXT, SUGGESTED_FOLDER } from "./folderText";

const TREE = "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FStudium%20Autopilot";

describe("the Android storage step's folder", () => {
  it("names a picked tree as the Files app shows its place", () => {
    expect(folderPath(TREE)).toBe("Documents › Studium Autopilot");
    expect(folderPath("content://com.android.externalstorage.documents/tree/1A2B-3C4D%3AUni%2FUnterlagen")).toBe("SD-Karte › Uni › Unterlagen");
    expect(folderPath("content://com.android.externalstorage.documents/tree/primary%3A")).toBe("Interner Speicher");
  });

  it("suggests Documents › Studium Autopilot before a pick and says what a lost grant means", () => {
    expect(folderRow(null)).toMatchObject({ title: SUGGESTED_FOLDER, picked: false });
    expect(folderRow({ kind: "none" })).toMatchObject({ title: SUGGESTED_FOLDER, picked: false });
    expect(folderRow({ kind: "ready", uri: TREE, name: "Studium Autopilot" })).toMatchObject({ title: "Documents › Studium Autopilot", picked: true });
    const lost = folderRow({ kind: "lost", uri: TREE });
    expect(lost).toMatchObject({ title: "Documents › Studium Autopilot", picked: false });
    expect(lost.meta).toContain("Neuinstallation");
  });
});

// A3-3, A205: a grant lost while signed in failed the sync with nothing said, and Einstellungen had no row to pick again.
describe("Einstellungen' folder row on Android", () => {
  it("names the picked folder, and a lost one in warn with what a tap does", () => {
    expect(folderSettingRow({ kind: "ready", uri: TREE, name: "Studium Autopilot" }, false)).toMatchObject({ title: "Documents › Studium Autopilot", warn: false });
    expect(folderSettingRow({ kind: "lost", uri: TREE }, false)).toEqual({ title: "Documents › Studium Autopilot", detail: FOLDER_LOST_TEXT, warn: true });
    expect(FOLDER_LOST_TEXT).toMatch(/neu wählen/);
    expect(folderSettingRow({ kind: "none" }, false).warn).toBe(true);
    expect(folderSettingRow({ kind: "ready", uri: TREE, name: "Studium Autopilot" }, true)).toMatchObject({ detail: NOT_LOCAL_TEXT, warn: true });
    expect(folderSettingRow(null, false).warn).toBe(false);
  });

  it("is the row Einstellungen shows on Android, picking with the setup's flow, and the sync note names a lost folder", () => {
    const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
    const data = read("../settings/DataSettings.tsx");
    expect(data).toMatch(/device === "Android" \? \(\s*<FolderSettingRow/);
    expect(data).toMatch(/useFolderPick\(recheck\)/);
    expect(read("../shell/SyncNote.tsx")).toMatch(/withFolderLost\(note, folderLost\)/);
  });
});
