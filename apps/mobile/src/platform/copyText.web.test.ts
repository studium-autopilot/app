import { afterEach, describe, expect, it, vi } from "vitest";
import { DESKTOP_BRIDGE_NAME } from "../native/desktopBridge";
import { copyText } from "./copyText.web";

afterEach(() => vi.unstubAllGlobals());

const inWindowsApp = (copy: (text: string) => Promise<void>) =>
  vi.stubGlobal(DESKTOP_BRIDGE_NAME, { version: 1, window: { copyText: copy } });

describe("copying in the Windows app", () => {
  it("says so only once the text is on the clipboard", async () => {
    const clipboard: string[] = [];
    inWindowsApp(async (text) => void clipboard.push(text));
    expect(await copyText("Soll\tHaben")).toBe(true);
    expect(clipboard).toEqual(["Soll\tHaben"]);
    inWindowsApp(async () => Promise.reject(new Error("bad text")));
    expect(await copyText("x")).toBe(false);
  });
});
