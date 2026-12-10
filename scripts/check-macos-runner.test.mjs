import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PROBE_MARKER, probeCopies, runner, runsOn, triggers, workflowProblems } from "./check-macos-runner.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const workflow = (name) => readFileSync(fileURLToPath(new URL(`../.github/workflows/${name}`, import.meta.url)), "utf8");
const simShots = workflow("sim-shots.yml");
const job = "jobs:\n  shots:\n    runs-on: xcode-27\n";

describe("triggers", () => {
  it("reads the repo's workflows", () => {
    expect(triggers(simShots)).toEqual(["workflow_dispatch"]);
    expect(triggers(workflow("checks.yml"))).toEqual(["push", "pull_request"]);
  });

  it("reads every form GitHub takes for one or more events", () => {
    expect(triggers(`on: workflow_dispatch\n${job}`)).toEqual(["workflow_dispatch"]);
    expect(triggers(`"on": [workflow_dispatch, 'push']\n${job}`)).toEqual(["workflow_dispatch", "push"]);
    expect(triggers(`on:\n  - workflow_dispatch\n  - schedule\n${job}`)).toEqual(["workflow_dispatch", "schedule"]);
    expect(triggers(`on:\n  # by hand\n  workflow_dispatch:\n    inputs:\n      a:\n        type: string\n\n  push: # also\n${job}`)).toEqual(["workflow_dispatch", "push"]);
  });

  it("gives up on what it can't read, which the check then refuses", () => {
    expect(triggers(`on: {workflow_dispatch: {}}\n${job}`)).toBeNull();
    expect(triggers(`on:\n${job}`)).toBeNull();
    expect(triggers(`on: workflow_dispatch\n'on': push\n${job}`)).toBeNull();
    expect(triggers(`on:\n    workflow_dispatch:\n  push:\n${job}`)).toBeNull();
    expect(triggers(job)).toBeNull();
  });
});

describe("runsOn", () => {
  it("reads each runs-on value on its line or indented below it, and nothing else", () => {
    expect(runsOn(simShots)).toEqual(["xcode-27"]);
    expect(runsOn(workflow("checks.yml"))).toEqual(["ubuntu-24.04"]);
    const jobs = "jobs:\n  a:\n    'runs-on':\n      - self-hosted\n\n      - macOS\n    steps: []\n  b:\n    runs-on: [ubuntu-24.04] # macos-26\n";
    expect(runsOn(jobs)).toEqual(["- self-hosted\n\n      - macOS", "[ubuntu-24.04]"]);
  });
});

describe("runner", () => {
  it("finds macOS labels in runs-on only, not in a script, a comment or other words", () => {
    expect(runner(simShots)).toBe("macos");
    expect(runner("    runs-on: macos-26\n")).toBe("macos");
    expect(runner("    runs-on: [self-hosted, macos-latest-xlarge]\n")).toBe("macos");
    expect(runner("    runs-on:\n      group: big\n      labels: macOS-15-arm64\n")).toBe("macos");
    expect(runner(workflow("checks.yml"))).toBeNull();
    expect(runner("    # macos-26 has no iOS 27 SDK\n    runs-on: ubuntu-24.04 # not xcode-27\n")).toBeNull();
    expect(runner("    runs-on: ubuntu-24.04\n    steps:\n      - run: echo nomacos-26 xcode-27b\n")).toBeNull();
    expect(runner("    runs-on: ubuntu-24.04\n    steps:\n      - run: |\n          echo use macos-26 or xcode-27\n")).toBeNull();
    expect(runner("    runs-on: [self-hosted, macOS]\n")).toBeNull();
  });

  it("can't read an expression or an alias, which the check then treats as possibly macOS", () => {
    expect(runner("        os: [ubuntu-24.04, ubuntu-22.04]\n    runs-on: ${{ matrix.os }}\n")).toBe("expression");
    expect(runner("    runs-on: ${{ vars.RUNNER }}\n")).toBe("expression");
    expect(runner("    runs-on:\n      - self-hosted\n      - ${{ inputs.label }}\n")).toBe("expression");
    expect(runner("    runs-on: *mac\n")).toBe("expression");
  });
});

describe("workflowProblems", () => {
  it("passes the repo's workflows", () => {
    expect(workflowProblems([["sim-shots.yml", simShots], ["checks.yml", workflow("checks.yml")]])).toEqual({ problems: [], manual: ["sim-shots.yml"] });
  });

  it("refuses a macOS workflow with any trigger but a manual start, which would bill every push", () => {
    const pushed = simShots.replace("on:\n  workflow_dispatch:", "on:\n  push:\n  workflow_dispatch:");
    expect(workflowProblems([["sim-shots.yml", pushed]]).problems).toEqual([
      "sim-shots.yml: runs on macOS but starts on push, workflow_dispatch; give it workflow_dispatch as its only trigger",
    ]);
    const copied = workflow("checks.yml").replace("runs-on: ubuntu-24.04", "runs-on: macos-26");
    expect(workflowProblems([["checks.yml", copied]]).problems).toEqual([
      "checks.yml: runs on macOS but starts on push, pull_request; give it workflow_dispatch as its only trigger",
    ]);
    expect(workflowProblems([["x.yml", `on: {push: {}}\n${job}`]]).problems).toEqual([
      "x.yml: runs on macOS and its on: is not one this check reads; write it as on: workflow_dispatch",
    ]);
  });

  it("refuses a runner picked by an expression unless the workflow starts by hand only", () => {
    const picked = workflow("checks.yml").replace("runs-on: ubuntu-24.04", "runs-on: ${{ vars.RUNNER }}");
    expect(workflowProblems([["checks.yml", picked]]).problems).toEqual([
      "checks.yml: picks its runner with an expression, which may give macOS, but starts on push, pull_request; give it workflow_dispatch as its only trigger",
    ]);
    const manual = simShots.replace("runs-on: xcode-27", "runs-on: ${{ vars.RUNNER }}");
    expect(workflowProblems([["sim-shots.yml", manual]])).toEqual({ problems: [], manual: ["sim-shots.yml"] });
  });

  it("passes a Linux workflow whose script names a macOS label", () => {
    const hint = workflow("checks.yml").replace(/^(\s+)- run: (.*)$/m, "$1- run: echo 'shots: gh workflow run sim-shots.yml (macos-26, xcode-27)'\n$1- run: $2");
    expect(hint).toContain("xcode-27");
    expect(workflowProblems([["checks.yml", hint]])).toEqual({ problems: [], manual: [] });
  });
});

describe("probeCopies", () => {
  it("knows the probe by a string it holds, and finds no committed copy in apps/", () => {
    expect(readFileSync(fileURLToPath(new URL("./engine-probe.tsx", import.meta.url)), "utf8")).toContain(PROBE_MARKER);
    expect(probeCopies(root)).toEqual([]);
  });
});
