import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WEB_CONNECTOR_STARTS } from "../apps/mobile/src/native/webConnector";
import { checkMore, checkRoutes, CONNECTOR_STATES, MORE_OPTIONS, split, WORKFLOW_OPTIONS } from "./sim-shots-args.mjs";

const script = fileURLToPath(new URL("./sim-shots-args.mjs", import.meta.url));
const args = (text) => checkMore(text).args;
const error = (text) => checkMore(text).error;

describe("split", () => {
  it("splits at blanks and keeps quoted spaces and quotes of the other kind", () => {
    expect(split(`--first-name Alexandra --set 'colourSet="obsidian"'`).args).toEqual(["--first-name", "Alexandra", "--set", 'colourSet="obsidian"']);
    expect(split(`  --type "Nächste Woche"\t--scroll\n`).args).toEqual(["--type", "Nächste Woche", "--scroll"]);
    expect(split(`a'b c'"d"`).args).toEqual(["ab cd"]);
    expect(split(`--first-name ''`).args).toEqual(["--first-name", ""]);
    expect(split("   ").args).toEqual([]);
  });

  it("never runs what it splits: substitutions and operators are plain text", () => {
    expect(split("--first-name $(touch x) `id` a;b&&c|d").args).toEqual(["--first-name", "$(touch", "x)", "`id`", "a;b&&c|d"]);
  });

  it("refuses an unmatched quote and any backslash, which xargs and a shell read differently", () => {
    expect(split("--type 'oops").error).toMatch(/unmatched '/);
    expect(split(`--set "colourSet=\\"obsidian\\""`).error).toMatch(/no backslashes/);
    expect(split("--type Nächste\\ Woche").error).toMatch(/no backslashes/);
  });
});

describe("checkMore", () => {
  it("passes every option it takes, with its value", () => {
    expect(args("")).toEqual([]);
    expect(args(`--first-name Alexandra --set 'colourSet="obsidian"'`)).toEqual(["--first-name", "Alexandra", "--set", 'colourSet="obsidian"']);
    expect(args("--tap 'Seiten|Studium' --type Elastizität --turn landscape --wait 8 --connector text-off --scroll --drag --fresh")).toEqual([
      "--tap", "Seiten|Studium", "--type", "Elastizität", "--turn", "landscape", "--wait", "8", "--connector", "text-off", "--scroll", "--drag", "--fresh",
    ]);
    expect(args("--set appearance='\"dark\"' --set notificationsOn=false")).toEqual(["--set", 'appearance="dark"', "--set", "notificationsOn=false"]);
  });

  it("refuses an option that is missing its value, at the end or before another option", () => {
    expect(error("--first-name")).toBe("more: --first-name needs a value");
    expect(error("--tap")).toBe("more: --tap needs a value");
    expect(error("--first-name --scroll")).toBe("more: --first-name needs a value");
    expect(error("--scroll --wait")).toBe("more: --wait needs a value");
  });

  it("refuses help, unknown options and stray words", () => {
    for (const word of ["-h", "--help", "--taps", "Alexandra", "--first-name=Alexandra", "", "toString", "__proto__"]) {
      expect(error(`'${word}'`)).toMatch(/is not an option it takes; it takes --first-name /);
    }
    expect(error("--scroll Alexandra")).toMatch(/"Alexandra" is not an option/);
  });

  it("refuses the options the workflow sets itself", () => {
    for (const option of WORKFLOW_OPTIONS) expect(error(`--tap x ${option} y`)).toBe(`more: ${option} is set by this workflow, not through more`);
  });

  it("refuses values mac-sim-run.sh would misread or the shoot unit could not use", () => {
    expect(error("--turn sideways")).toMatch(/--turn "sideways": the value is portrait or landscape/);
    expect(error("--wait 2.5")).toMatch(/whole number of seconds/);
    expect(error("--wait soon")).toMatch(/whole number of seconds/);
    expect(error("--connector text-of")).toMatch(/--connector "text-of": the value is a state of the connector's stand-in/);
    expect(error("--set colourSet")).toMatch(/is <device_value key>=<JSON>/);
    expect(error("--set =1")).toMatch(/is <device_value key>=<JSON>/);
    expect(error("--set colourSet=obsidian")).toMatch(/holds no JSON after colourSet=/);
    expect(error("--first-name ''")).toMatch(/--first-name "": the value is empty/);
    expect(error("--tap 'a\tb'")).toMatch(/control character/);
    expect(error("--type 'two\nlines'")).toMatch(/control character/);
  });

  it("refuses - as a tap or a text, which the shoot unit's plan reads as none", () => {
    expect(error("--tap -")).toBe('more: --tap "-": the value is -, which the shoot unit reads as none');
    expect(error("--type -")).toBe('more: --type "-": the value is -, which the shoot unit reads as none');
    expect(args("--tap '- 1' --type -1")).toEqual(["--tap", "- 1", "--type", "-1"]);
  });
});

describe("checkRoutes", () => {
  it("passes the map's route syntax and adds the probe", () => {
    const routes =
      "/,heute=/,/mensa::tap=Seiten|Studium,/studium/suche::type=Nächste Woche::scroll,suche=/studium::scroll::drag," +
      "gruppe=/::tap=Gruppen fehlen|Quant. Methoden Übung,/debug-widgets?part=lock,woche=/debug-widgets?part=week";
    expect(checkRoutes(routes, false)).toEqual({ routes });
    expect(checkRoutes("/", true)).toEqual({ routes: "/,engine=/debug-engine" });
    expect(checkRoutes("", true)).toEqual({ routes: "engine=/debug-engine" });
  });

  it("refuses what mac-sim-run.sh would shoot wrong without saying so", () => {
    expect(checkRoutes("", false).error).toBe("routes: none given");
    expect(checkRoutes("termine", false).error).toMatch(/"termine": each route is \[<name>=\]\/<path>/);
    expect(checkRoutes("/,", false).error).toMatch(/"": each route/);
    expect(checkRoutes("heute=termine", false).error).toMatch(/each route/);
    expect(checkRoutes("=/", false).error).toMatch(/a name before = is not empty and has no \/ or \\$/);
    expect(checkRoutes("a/b=/", false).error).toMatch(/a name before = is not empty and has no \/ or \\$/);
    expect(checkRoutes("a\\b=/", false).error).toMatch(/a name before = is not empty and has no \/ or \\$/);
    expect(checkRoutes("/studium::scrol", false).error).toMatch(/::scrol is not ::tap=<labels>/);
    expect(checkRoutes("/mensa::tap=", false).error).toMatch(/::tap= is not/);
    expect(checkRoutes("/\t/x", false).error).toMatch(/control character/);
  });

  it("refuses a value pasted with the quotes of a RUN line, which no shell strips here", () => {
    for (const routes of ['"heute=/,vorname=/vorname"', "'heute=/'", "heute=/,'vorname=/vorname'", '/"']) {
      expect([routes, checkRoutes(routes, false).error]).toEqual([routes, expect.stringMatching(/routes take no shell quotes; paste heute=\/,\/termine/)]);
    }
  });

  it("refuses a name the artifact upload would refuse in a file name, after the build", () => {
    for (const ch of ['"', ":", "<", ">", "|", "*", "?"]) {
      const routes = `heute=/,a${ch}b=/termine`;
      expect([routes, checkRoutes(routes, false).error]).toEqual([routes, expect.stringMatching(/the name ends the shot's file name, which can't hold/)]);
    }
    expect(checkRoutes("Woche: KW 48=/termine", false).error).toMatch(/can't hold/);
    expect(checkRoutes("fehlt-etwas?=/wunsch", false).error).toMatch(/can't hold/);
  });

  it("refuses a space before or after a comma, =, :: or |, and at either end", () => {
    for (const routes of ["/, /termine", "heute=/ ,/termine", "/termine ", "/, heute=/", "heute =/", "heute= /", "/studium ::scroll",
      "/::tap=Seiten |Studium", "/::tap=Seiten| Studium", "/::type= Makro", "/::type=Makro ", "/::scroll ", " "]) {
      expect([routes, checkRoutes(routes, false).error]).toEqual([routes, expect.stringMatching(/: no spaces around commas, =, :: or \|$/)]);
    }
  });

  it("refuses - as a tap or a text, which the shoot unit's plan reads as none", () => {
    expect(checkRoutes("/x::tap=-", false).error).toBe('routes: "/x::tap=-": ::tap=- is -, which the shoot unit reads as none');
    expect(checkRoutes("/x::scroll::type=-", false).error).toMatch(/::type=- is -/);
  });

  it("passes every route the verification map's RUN lines name", () => {
    const dir = fileURLToPath(new URL("../.claude/skills/verify-app/features/", import.meta.url));
    const text = readdirSync(dir).filter((name) => name.endsWith(".md")).map((name) => readFileSync(join(dir, name), "utf8")).join("\n");
    // A RUN line may wrap inside a value, which Markdown reads as one space; <…> is the syntax line, not a route.
    const values = [...text.replace(/\r?\n\s*/g, " ").matchAll(/--routes "([^"<]*)"/g)].map((m) => m[1]);
    expect(values.length).toBeGreaterThan(50);
    for (const routes of values) expect([routes, checkRoutes(routes, false)]).toEqual([routes, { routes }]);
  });
});

describe("the allowlist matches mac-sim-run.sh's parser", () => {
  const parser = readFileSync(fileURLToPath(new URL("./mac-sim-run.sh", import.meta.url)), "utf8").split("while [ $# -gt 0 ]; do")[1].split("esac")[0];
  const cases = [...parser.matchAll(/^\s+([-\w|]+)\)(.*?);;$/gm)].flatMap(([, names, body]) => names.split("|").map((name) => [name, body.includes("$2")]));

  it("knows each of its options, and which of them take a value", () => {
    expect(cases.length).toBeGreaterThan(15);
    for (const [name, takesValue] of cases) {
      if (MORE_OPTIONS.has(name)) expect([name, MORE_OPTIONS.get(name) !== null]).toEqual([name, takesValue]);
      else expect([name, WORKFLOW_OPTIONS.includes(name) || name === "-h" || name === "--help"]).toEqual([name, true]);
    }
    const known = new Set(cases.map(([name]) => name));
    for (const name of [...MORE_OPTIONS.keys(), ...WORKFLOW_OPTIONS]) expect([name, known.has(name)]).toEqual([name, true]);
  });

  it("knows the exact connector stand-in states of webConnector.ts", () => {
    expect([...CONNECTOR_STATES].sort()).toEqual([...WEB_CONNECTOR_STARTS].sort());
  });
});

describe("the step", () => {
  const run = (env) => {
    const dir = mkdtempSync(join(tmpdir(), "sim-shots-args-"));
    try {
      const file = join(dir, "args");
      const result = spawnSync(process.execPath, [script, file], { env: { ...process.env, ...env }, encoding: "utf8" });
      return { status: result.status, out: result.stdout, args: result.status === 0 ? readFileSync(file, "utf8").split("\0").slice(0, -1) : null };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("writes --routes and more's arguments, each ended by a NUL byte", () => {
    const result = run({ ROUTES: "heute=/", MORE: `--first-name 'Anna Lena' --scroll`, ENGINE_PROBE: "true" });
    expect(result.status).toBe(0);
    expect(result.args).toEqual(["--routes", "heute=/,engine=/debug-engine", "--first-name", "Anna Lena", "--scroll"]);
  });

  it("fails with one ::error:: line per input, the input's text kept on that line", () => {
    const result = run({ ROUTES: "", MORE: "'\n::add-mask::secret'", ENGINE_PROBE: "false" });
    expect(result.status).toBe(2);
    expect(result.out.trim().split("\n")).toEqual(["::error::routes: none given", '::error::more: "\\n::add-mask::secret" holds a control character']);
  });

  it("fails a RUN line's routes pasted with their quotes in the first step", () => {
    const result = run({ ROUTES: '"heute=/,vorname=/vorname"', MORE: "", ENGINE_PROBE: "false" });
    expect(result.status).toBe(2);
    expect(result.out).toMatch(/^::error::routes: "\\"heute=\/": routes take no shell quotes/);
  });

  it("runs under the image's node with nothing installed: no imports but node's own", () => {
    const source = readFileSync(script, "utf8");
    expect([...source.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]).every((name) => name.startsWith("node:"))).toBe(true);
    expect(execFileSync(process.execPath, ["--check", script]).toString()).toBe("");
  });
});
