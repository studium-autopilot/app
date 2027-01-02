import { describe, expect, it } from "vitest";
import { launchOf, type LaunchContext } from "./launch";

const ELECTRON = "C:\\repo\\node_modules\\electron\\dist\\electron.exe";
const EXE = "C:\\Users\\student\\AppData\\Local\\Programs\\studium-autopilot\\Studium Autopilot.exe";
const none = () => false;
const fromSource: LaunchContext = { firstArg: 2, build: "source", packaged: false, hasSwitch: none };
const shipped: LaunchContext = { firstArg: 1, build: "release", packaged: true, hasSwitch: none };
const accepted = { kind: "accepted", profileFolder: null, query: "", link: null, route: null };
const TOKEN = "Ab3_-".repeat(20);

describe("release launch-arg refusal", () => {
  it("accepts source/check harness switches, and in release accepts only nothing or an absolute file path", () => {
    expect(launchOf([ELECTRON, "apps/desktop", "--sa-profile=D:\\probe", "--sa-query=?saDemo=1"], fromSource)).toEqual({
      kind: "accepted",
      profileFolder: "D:\\probe",
      query: "?saDemo=1",
      link: null,
      route: null,
    });
    expect(launchOf([EXE], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "C:\\Users\\student\\Downloads\\Folien.pdf"], shipped)).toEqual(accepted);
    expect(launchOf([EXE, "-Embedding"], shipped)).toEqual(accepted);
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

  it("takes one link to a page of the app, alone", () => {
    for (const link of [
      "studiumautopilot://termine",
      "studiumautopilot://termine/",
      "studiumautopilot:///studium/B180",
      "studiumautopilot://termine/own%3Aabc",
      "studiumautopilot://termine/ilias%3Aexc%2F5310130%2Fsubmission%2F1b6e9c7f%2F2026-11-18",
      "studiumautopilot://termine?ab=laeuft",
      "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim",
      `studiumautopilot://approve/${TOKEN}`,
    ])
      expect(launchOf([EXE, link], shipped), link).toEqual({ ...accepted, link });
  });

  it("refuses a link with anything else in it or beside it", () => {
    for (const link of [
      "studiumautopilot://termine --remote-debugging-port=9333",
      'studiumautopilot://termine" --remote-debugging-pipe "',
      "studiumautopilot:--remote-debugging-port=9333",
      "studiumautopilot://--inspect",
      "studiumautopilot://termine\n--inspect",
      "studiumautopilot://termine\n",
      "studiumautopilot://termine\\..\\x",
      "studiumautopilot://termine/../abgleich",
      "studiumautopilot://termine/%2e%2E/abgleich",
      "studiumautopilot://termine/..%2Fabgleich",
      "studiumautopilot://termine/a%2F%2e%2E%2Fabgleich",
      "studiumautopilot://termine/%2Fabgleich",
      "studiumautopilot://termine/a%5Cb",
      "studiumautopilot://termine/%E0%A4%A",
      "studiumautopilot://termine/%00",
      "studiumautopilot://termine#x",
      "studiumautopilot://evil.example/termine",
      "studiumautopilot://user@termine",
      "studiumautopilot:////termine",
      "studiumautopilot://ki-bestaetigen",
      "studiumautopilot://debug-ui",
      "studiumautopilot://abgleich?code=1",
      "studiumautopilot://karteikarten/d1?draft=1",
      "studiumautopilot://termine?saDemo=1",
      "studiumautopilot://approve/short",
      `studiumautopilot://approve/${TOKEN}?next=x`,
      `studiumautopilot://approve/${TOKEN}/yes`,
      `studiumautopilot://termine/${"a".repeat(1100)}`,
      ` studiumautopilot://termine`,
      "STUDIUMAUTOPILOT://termine",
      "https://mcp.studium-autopilot.de/approve/x",
      "file:///C:/Windows/win.ini",
    ])
      expect(launchOf([EXE, link], shipped), link).toEqual({ kind: "refused", argument: link });

    const link = "studiumautopilot://termine";
    for (const args of [
      [link, "--remote-debugging-pipe"],
      ["--remote-debugging-pipe", link],
      ["C:\\Folien.pdf", link],
      [link, link],
    ])
      expect(launchOf([EXE, ...args], shipped).kind, args.join(" ")).toBe("refused");
    expect(launchOf([EXE, link], { ...shipped, hasSwitch: (name) => name === "inspect" }).kind).toBe("refused");
  });

  it("decides on a long hostile link at once", () => {
    const before = performance.now();
    expect(launchOf([EXE, `studiumautopilot://${"a".repeat(1000)}"`], shipped).kind).toBe("refused");
    expect(performance.now() - before).toBeLessThan(1000);
  });
});
