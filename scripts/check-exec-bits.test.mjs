import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EXECUTABLE, modeProblems, modes, runByPath } from "./check-exec-bits.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const workflow = (name) => readFileSync(fileURLToPath(new URL(`../.github/workflows/${name}`, import.meta.url)), "utf8");

describe("modes", () => {
  it("reads git ls-files -s, paths with spaces included", () => {
    const out = "100644 a569fb06d92a41b05bc7c48079ecad2ee54a8be2 0\tscripts/a.mjs\n100755 20b5937de06fa3d87948c5686ee66cd7290a8b70 0\tdocs/b c.sh\n";
    expect([...modes(out)]).toEqual([["scripts/a.mjs", "100644"], ["docs/b c.sh", "100755"]]);
  });
});

describe("runByPath", () => {
  it("finds the scripts the sim-shots workflow runs as commands, not those it hands to node or copies", () => {
    expect(runByPath(workflow("sim-shots.yml"))).toEqual(["scripts/mac-build-sim.sh", "scripts/mac-sim-run.sh"]);
    expect(runByPath(workflow("checks.yml"))).toEqual([]);
  });

  it("reads each command position and nothing else", () => {
    const steps = [
      "      - run: scripts/a.sh",
      "        run: ./scripts/b.sh --x",
      '          fp=$(scripts/c.sh --fingerprint)',
      "          true && scripts/d.sh; false || apps/connector/scripts/e.sh | tee x",
      "          if true; then scripts/f.sh; fi",
      "          node scripts/no.mjs && bash scripts/no.sh && cp scripts/no.tsx x",
      "          # scripts/commented.sh",
      "          echo x # then scripts/commented.sh",
      "        description: Also the probe (scripts/no-probe.tsx)",
      "          key: sim-${{ hashFiles('scripts/no/**') }}",
    ].join("\n");
    expect(runByPath(steps)).toEqual(["apps/connector/scripts/e.sh", "scripts/a.sh", "scripts/b.sh", "scripts/c.sh", "scripts/d.sh", "scripts/f.sh"]);
  });
});

describe("modeProblems", () => {
  const committed = new Map([
    ["scripts/run.sh", EXECUTABLE],
    ["scripts/sourced.sh", "100644"],
    ["scripts/tool.py", "100644"],
    ["scripts/tool.mjs", "100644"],
  ]);

  it("wants every shell script and everything a workflow runs by path executable, and names the fix", () => {
    const { problems, checked } = modeProblems(committed, [["w.yml", "    run: |\n      scripts/tool.py\n      node scripts/tool.mjs\n"]]);
    expect(checked).toBe(3);
    expect(problems).toEqual([
      "scripts/sourced.sh (a shell script) has mode 100644; fix: git update-index --chmod=+x scripts/sourced.sh",
      "scripts/tool.py (run by path in w.yml) has mode 100644; fix: git update-index --chmod=+x scripts/tool.py",
    ]);
  });

  it("refuses a path a workflow runs that isn't committed", () => {
    expect(modeProblems(new Map(), [["w.yml", "    run: scripts/gone.sh\n"]]).problems).toEqual([
      "w.yml: runs scripts/gone.sh by path, which isn't a committed file",
    ]);
  });

  it("passes on this repo", () => {
    const repo = modes(execFileSync("git", ["ls-files", "-s"], { cwd: root, encoding: "utf8" }));
    const { problems } = modeProblems(repo, [["sim-shots.yml", workflow("sim-shots.yml")], ["checks.yml", workflow("checks.yml")]]);
    expect(problems).toEqual([]);
  });
});
