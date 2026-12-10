import { describe, expect, it } from "vitest";
import { launchOf, type LaunchContext } from "./launch";

const ELECTRON = "C:\\repo\\node_modules\\electron\\dist\\electron.exe";
const EXE = "C:\\Users\\student\\AppData\\Local\\Programs\\studium-autopilot\\Studium Autopilot.exe";
const none = () => false;
/** `npx electron apps/desktop …`: Electron's own exe, then the app's folder. */
const fromSource: LaunchContext = { firstArg: 2, build: "source", packaged: false, hasSwitch: none };
/** The installed exe (or the Store's alias to it). */
const shipped: LaunchContext = { firstArg: 1, build: "release", packaged: true, hasSwitch: none };
const accepted = { kind: "accepted", profileFolder: null, query: "" };

describe("the launch arguments of a build from source", () => {
  it("take a throwaway profile and the page's query, as the smoke test and the web harness pass them", () => {
    expect(launchOf([ELECTRON, "apps/desktop", "--sa-profile=D:\\probe", "--sa-query=?saDemo=1&saDate=2026-11-16"], fromSource)).toEqual({
      kind: "accepted",
      profileFolder: "D:\\probe",
      query: "?saDemo=1&saDate=2026-11-16",
    });
  });

  it("take nothing else for the page: no query without its `?`, no empty profile", () => {
    expect(launchOf([ELECTRON, "apps/desktop", "--sa-profile=", "--sa-query=saDemo=1"], fromSource)).toEqual(accepted);
    expect(launchOf([ELECTRON, "apps/desktop"], fromSource)).toEqual(accepted);
  });

  it("leave Chromium's own switches to Chromium", () => {
    expect(launchOf([ELECTRON, "apps/desktop", "--remote-debugging-port=9333", "--sa-query=?saDemo=1"], fromSource)).toEqual({
      kind: "accepted",
      profileFolder: null,
      query: "?saDemo=1",
    });
  });

  it("start after the exe and the app's folder: neither is an argument", () => {
    expect(launchOf(["--sa-query=?saDemo=1", "--sa-profile=D:\\probe", "x"], fromSource)).toEqual(accepted);
  });
});

describe("the launch arguments of the shipped app", () => {
  it("start it as Windows does: with nothing, or a file path it ignores", () => {
    expect(launchOf([EXE], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "C:\\Users\\student\\Downloads\\Folien.pdf"], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "\\\\server\\share\\Folien.pdf"], shipped)).toEqual(accepted);
  });

  it("refuse its own switches: no throwaway profile, no query for the page", () => {
    for (const arg of ["--sa-query=?saDemo=worst", "--sa-query=saDemo%3Dworst", "--sa-profile=D:\\x", "--sa-anything"]) {
      expect(launchOf([EXE, arg], shipped), arg).toEqual({ kind: "refused", argument: arg });
    }
  });

  it("refuse every Chromium and Node switch, in each spelling Chromium reads on Windows", () => {
    const doors = [
      "--remote-debugging-port=9333",
      "--remote-debugging-pipe",
      "--inspect=9334",
      "--js-flags=--allow-natives-syntax",
      "--remote-allow-origins=*",
      "--user-data-dir=D:\\x",
      "--load-extension=D:\\x",
      "--proxy-server=127.0.0.1:1",
      "--host-rules=MAP * 127.0.0.1",
      "--ignore-certificate-errors",
      "--no-sandbox",
      "-remote-debugging-port=9333",
      "/remote-debugging-port=9333",
      "--REMOTE-DEBUGGING-PORT=9333",
      "--",
      "--single-argument",
    ];
    for (const arg of doors) expect(launchOf([EXE, arg], shipped), arg).toEqual({ kind: "refused", argument: arg });
  });

  it("refuse anything that isn't a file path, also after one", () => {
    for (const arg of ["", "Folien.pdf", "app://studium/?saDemo=1", "https://example.org/", "D:relative.pdf"]) {
      expect(launchOf([EXE, arg], shipped).kind, JSON.stringify(arg)).toBe("refused");
    }
    expect(launchOf([EXE, "C:\\Folien.pdf", "--remote-debugging-pipe"], shipped)).toEqual({ kind: "refused", argument: "--remote-debugging-pipe" });
  });

  it("refuse a switch Chromium found where process.argv shows none", () => {
    const sees = (name: string) => name === "remote-debugging-port";
    expect(launchOf([EXE, "C:\\Folien.pdf"], { ...shipped, hasSwitch: sees })).toEqual({ kind: "refused", argument: "remote-debugging-port" });
  });

  it("hold for the release also when its exe is renamed to Electron's, and for any packaged build but the check's", () => {
    expect(launchOf([ELECTRON, "--sa-profile=D:\\x"], { ...shipped, packaged: false }).kind).toBe("refused");
    expect(launchOf([EXE, "--sa-profile=D:\\x"], { ...shipped, build: "source" }).kind).toBe("refused");
    expect(launchOf([EXE, "--sa-profile=D:\\x", "--sa-query=?saDemo=1"], { ...shipped, build: "check" })).toEqual({
      kind: "accepted",
      profileFolder: "D:\\x",
      query: "?saDemo=1",
    });
  });
});
