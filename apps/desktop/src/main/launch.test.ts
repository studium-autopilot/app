import { describe, expect, it } from "vitest";
import { launchOf, type LaunchContext } from "./launch";

const ELECTRON = "C:\\repo\\node_modules\\electron\\dist\\electron.exe";
const EXE = "C:\\Users\\student\\AppData\\Local\\Programs\\studium-autopilot\\Studium Autopilot.exe";
const none = () => false;
const fromSource: LaunchContext = { firstArg: 2, build: "source", packaged: false, hasSwitch: none };
const shipped: LaunchContext = { firstArg: 1, build: "release", packaged: true, hasSwitch: none };
const accepted = { kind: "accepted", profileFolder: null, query: "", background: false, route: null };

describe("release launch-arg refusal", () => {
  it("accepts source/check harness switches, and in release accepts only nothing or an absolute file path", () => {
    expect(launchOf([ELECTRON, "apps/desktop", "--sa-profile=D:\\probe", "--sa-query=?saDemo=1"], fromSource)).toEqual({
      kind: "accepted",
      profileFolder: "D:\\probe",
      query: "?saDemo=1",
      background: false,
      route: null,
    });
    expect(launchOf([EXE], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "C:\\Users\\student\\Downloads\\Folien.pdf"], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "-Embedding"], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "refresh"], shipped)).toEqual({ ...accepted, background: true });
    expect(launchOf([EXE, "page:/termine/a"], shipped)).toEqual({ ...accepted, route: "/termine/a" });
    expect(launchOf([EXE, "--sa-profile=D:\\x", "--sa-query=?saDemo=1"], { ...shipped, build: "check" }).kind).toBe(
      "accepted",
    );
  });

  it("refuses app switches, Chromium/Node switches, non-file arguments, hidden Chromium switches, and packaged builds", () => {
    for (const arg of [
      "--sa-query=?saDemo=worst",
      "--sa-profile=D:\\x",
      "--remote-debugging-port=9333",
      "--remote-debugging-pipe",
      "--inspect=9334",
      "--user-data-dir=D:\\x",
      "--proxy-server=127.0.0.1:1",
      "--ignore-certificate-errors",
      "--no-sandbox",
      "/remote-debugging-port=9333",
      "app://studium/?saDemo=1",
      "D:relative.pdf",
      "-Embedding=x",
      "--refresh",
      "page:https://example.org",
    ]) {
      expect(launchOf([EXE, arg], shipped), arg).toEqual({ kind: "refused", argument: arg });
    }
    expect(launchOf([EXE, "C:\\Folien.pdf", "--remote-debugging-pipe"], shipped)).toEqual({
      kind: "refused",
      argument: "--remote-debugging-pipe",
    });
    expect(
      launchOf([EXE, "C:\\Folien.pdf"], { ...shipped, hasSwitch: (name) => name === "remote-debugging-port" }),
    ).toEqual({ kind: "refused", argument: "remote-debugging-port" });
    expect(launchOf([ELECTRON, "--sa-profile=D:\\x"], { ...shipped, packaged: false }).kind).toBe("refused");
    expect(launchOf([EXE, "--sa-profile=D:\\x"], { ...shipped, build: "source" }).kind).toBe("refused");
  });
});
