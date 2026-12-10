import { describe, expect, it } from "vitest";
import { openOutside } from "./window";

/** The window's open handler as main.ts sets it, over an `openExternal` that records what Windows would be asked to open. */
function handler(fails = false) {
  const opened: string[] = [];
  const open = openOutside(async (url) => {
    opened.push(url);
    if (fails) throw new Error("no program for this scheme");
  });
  return { open, opened };
}

describe("a link the page opens (react-native-web's Linking.openURL asks for a new window)", () => {
  it("goes to the student's browser, never into a window of the app", () => {
    const { open, opened } = handler();
    expect(open({ url: "https://alma.uni-tuebingen.de/alma/pages/cs/sys/portal/hisinoneStartPage.faces" })).toEqual({ action: "deny" });
    expect(open({ url: "https://www.my-stuwe.de/mensa/" })).toEqual({ action: "deny" });
    expect(opened).toEqual(["https://alma.uni-tuebingen.de/alma/pages/cs/sys/portal/hisinoneStartPage.faces", "https://www.my-stuwe.de/mensa/"]);
  });

  it("hands a contact's mail address to the student's mail program", () => {
    const { open, opened } = handler();
    expect(open({ url: "mailto:pruefungsamt@wiwi.example.org" })).toEqual({ action: "deny" });
    expect(opened).toEqual(["mailto:pruefungsamt@wiwi.example.org"]);
  });

  it("opens a mail's plain http link in the browser and hands a contact's phone number to Windows", () => {
    const { open, opened } = handler();
    open({ url: "http://www.wiwi.uni-tuebingen.de/" });
    open({ url: "tel:+49707129" });
    expect(opened).toEqual(["http://www.wiwi.uni-tuebingen.de/", "tel:+49707129"]);
  });

  it("refuses everything else: the app's own pages, files, other schemes, a mail link with more than an address", () => {
    const { open, opened } = handler();
    for (const url of [
      "app://studium/",
      "file:///C:/Windows/System32/calc.exe",
      "javascript:alert(1)",
      "ms-settings:",
      "mailto:",
      "mailto:a@b.example?attach=C:/Users/s/secret.txt",
      "mailto:a@b.example&body=x",
      "tel:12;phone-context=x",
      "obsidian://open",
      "ftp://example.org/",
    ]) {
      expect(open({ url })).toEqual({ action: "deny" });
    }
    expect(opened).toEqual([]);
  });

  it("keeps the window as it is when Windows has no program for the link", async () => {
    const { open, opened } = handler(true);
    expect(open({ url: "https://ilias.uni-tuebingen.de/" })).toEqual({ action: "deny" });
    await Promise.resolve();
    expect(opened).toEqual(["https://ilias.uni-tuebingen.de/"]);
  });
});
