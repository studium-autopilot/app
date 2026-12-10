import { describe, expect, it } from "vitest";
import { parseArgs, stepError } from "./web-args.mjs";

const defaults = { options: { route: "/", "export-limit": null }, flags: { build: false } };
const sizeOf = (value) => (value === "ipad" ? { width: 1366, height: 1024 } : null);

describe("web-shot's command line", () => {
  it("keeps the steps and checks in the order given, with --back between them", () => {
    const { steps, options, flags } = parseArgs(
      ["--build", "--route", "/karteikarten", "--tap", "Lernen", "--expect", "Gut", "--back", "--expect-not", "Rückgängig", "--export-limit", "5"],
      defaults,
    );
    expect(flags.build).toBe(true);
    expect(options).toEqual({ route: "/karteikarten", "export-limit": "5" });
    expect(steps).toEqual([
      { kind: "tap", value: "Lernen" },
      { kind: "expect", value: "Gut" },
      { kind: "back", value: "" },
      { kind: "expect-not", value: "Rückgängig" },
    ]);
  });

  it("reads the aria checks", () => {
    const { steps } = parseArgs(["--expect-aria", 'button "Heute" [pressed]', "--expect-aria-not", "[checked]"], defaults);
    expect(steps.map((step) => step.kind)).toEqual(["expect-aria", "expect-aria-not"]);
  });

  it("names an argument it can't read", () => {
    expect(parseArgs(["--expect"], defaults)).toEqual({ error: "unknown or incomplete option --expect" });
    expect(parseArgs(["--forward"], defaults)).toEqual({ error: "unknown or incomplete option --forward" });
    expect(parseArgs(["--role", "tab"], defaults)).toEqual({ error: "--role needs a step after it" });
  });

  it("doesn't change the defaults it was given", () => {
    parseArgs(["--route", "/mensa"], defaults);
    expect(defaults.options.route).toBe("/");
  });
});

describe("a step's value", () => {
  const ok = { hasTime: false, sizeOf };
  it("refuses an empty check, which every page passes", () => {
    expect(stepError({ kind: "expect", value: "  " }, ok)).toBe('--expect takes a text that isn\'t empty: "  "');
    expect(stepError({ kind: "expect-not", value: "Gut" }, ok)).toBeNull();
  });

  it("puts --role only before a press, --field only before --type", () => {
    expect(stepError({ kind: "back", value: "", role: "tab" }, ok)).toBe("--role goes before --tap, --tap-exact or --long-press, not --back");
    expect(stepError({ kind: "expect", value: "Gut", field: "An" }, ok)).toBe("--field goes before --type, not --expect");
  });

  it("puts --files only before a press, and only files that exist", () => {
    const { steps } = parseArgs(["--files", "a.txt,b.pdf", "--tap", "Datei hinzufügen"], defaults);
    expect(steps).toEqual([{ kind: "tap", value: "Datei hinzufügen", files: "a.txt,b.pdf" }]);
    expect(parseArgs(["--files", "a.txt"], defaults)).toEqual({ error: "--files needs a step after it" });
    const exists = (path) => path !== "gone.txt";
    expect(stepError(steps[0], { ...ok, exists })).toBeNull();
    expect(stepError({ kind: "type", value: "x", files: "a.txt" }, ok)).toBe("--files goes before --tap, --tap-exact or --long-press, not --type");
    expect(stepError({ kind: "tap", value: "x", files: "a.txt,gone.txt" }, { ...ok, exists })).toBe("--files takes files separated by commas: no file gone.txt");
    expect(stepError({ kind: "tap", value: "x", files: "a.txt," }, ok)).toBe('--files takes files separated by commas: "a.txt," has an empty one');
  });

  it("checks the other steps' values as before", () => {
    expect(stepError({ kind: "scroll", value: "weit" }, ok)).toBe("--scroll takes pixels: weit");
    expect(stepError({ kind: "clock", value: "1000" }, ok)).toBe("--clock needs --time: the app's clock is the harness's only then");
    expect(stepError({ kind: "clock", value: "1000" }, { ...ok, hasTime: true })).toBeNull();
    expect(stepError({ kind: "resize", value: "ipad" }, ok)).toBeNull();
    expect(stepError({ kind: "shot", value: "Nach Pull" }, ok)).toBe("--shot takes a name of letters, digits and dashes: Nach Pull");
  });

  it("takes a link's path, from its first /", () => {
    expect(stepError({ kind: "link", value: "/einrichtung?von=obsidian&v=1" }, ok)).toBeNull();
    expect(stepError({ kind: "link", value: "studiumautopilot://einrichtung" }, ok)).toBe("--link takes the link's path, from its first /: studiumautopilot://einrichtung");
  });
});
