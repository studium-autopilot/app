import { describe, expect, it } from "vitest";
import { ASSISTANT_CHOICES, GUIDES, SERVER_NAME, shotFor } from "./assistantGuide";
import { createRenewalGate, guidePosition, guideTitle, terminalCommandLine } from "./assistantSteps";
import { addressLine } from "./sourceText";

const URL = "https://mcp.example/mcp";

describe("guidePosition", () => {
  it("counts the choice, the consent while the device has no link, one page per step and the code", () => {
    expect(guidePosition({ kind: "pick" }, true, "claude")).toEqual({ index: 1, count: 8 });
    expect(guidePosition({ kind: "consent" }, true, "claude")).toEqual({ index: 2, count: 8 });
    expect(guidePosition({ kind: "step", n: 1 }, true, "claude")).toEqual({ index: 3, count: 8 });
    expect(guidePosition({ kind: "code" }, true, "claude")).toEqual({ index: 8, count: 8 });
    expect(guidePosition({ kind: "step", n: 2 }, false, "claudeCode")).toEqual({ index: 3, count: 5 });
    expect(guidePosition({ kind: "code" }, false, "claudeCode")).toEqual({ index: 5, count: 5 });
  });

  it("before the choice counts the longest guide, so the count only shrinks once one is picked", () => {
    const longest = Math.max(...ASSISTANT_CHOICES.map((choice) => GUIDES[choice].steps.length));
    expect(guidePosition({ kind: "pick" }, true, null)).toEqual({ index: 1, count: longest + 3 });
    for (const choice of ASSISTANT_CHOICES) expect(guidePosition({ kind: "pick" }, true, choice).count).toBeLessThanOrEqual(longest + 3);
  });
});

describe("guideTitle", () => {
  it("says on each page what the student does there", () => {
    expect(guideTitle({ kind: "pick" }, null)).toBe("Welchen Assistenten nutzt du?");
    expect(guideTitle({ kind: "step", n: 1 }, "claude")).toBe("Öffne Claude");
    expect(guideTitle({ kind: "step", n: 1 }, "gemini")).toBe("Öffne Gemini");
    expect(guideTitle({ kind: "step", n: 1 }, "codex")).toBe("Öffne das Terminal");
    expect(guideTitle({ kind: "step", n: 1 }, "geminiCli")).toBe("Öffne das Terminal");
    expect(guideTitle({ kind: "code" }, "chatgpt")).toBe("Bestätige die Verbindung");
  });
});

describe("GUIDES", () => {
  it.each(ASSISTANT_CHOICES)("%s: every step says what to do in sentences, and the address reaches the assistant", (choice) => {
    const guide = GUIDES[choice];
    for (const step of guide.steps) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.lines.length).toBeGreaterThan(0);
      for (const line of step.lines) expect(line).toMatch(/\.$/);
    }
    const copied = guide.steps.some((step) => step.copy?.some((item) => typeof item.value !== "string"));
    const typed = guide.steps.some((step) => step.command?.(URL).includes(URL));
    expect(copied || typed).toBe(true);
  });

  it.each(ASSISTANT_CHOICES)("%s: the dialog marks only places of steps there are, and every step it marks draws it", (choice) => {
    const guide = GUIDES[choice];
    if (!guide.shot) return;
    const { shot } = guide;
    const marked = [...shot.fields.map((field) => field.step), shot.check?.step, shot.button.step].filter((n) => n !== undefined);
    for (const n of marked) {
      expect(n).toBeLessThanOrEqual(guide.steps.length);
      expect(shotFor(guide, n)).toBe(shot);
    }
    expect(shot.fields.some((field) => typeof field.value !== "string")).toBe(true);
    expect(shotFor(guide, 0)).toBeNull();
  });

  it("links only to the vendors' own help and pages over HTTPS", () => {
    for (const choice of ASSISTANT_CHOICES) {
      const { help, steps } = GUIDES[choice];
      if (help) expect(help.url).toMatch(/^https:\/\/(support\.claude\.com|help\.openai\.com|code\.claude\.com|learn\.chatgpt\.com|support\.google\.com|geminicli\.com)\//);
      for (const step of steps) if (step.open) expect(step.open.url).toMatch(/^https:\/\/(claude\.ai|chatgpt\.com|gemini\.google\.com)$/);
    }
  });

  it("gives Claude Code, Codex and Gemini CLI the commands their CLIs take, one per step: add over HTTP for every project, then their own login", () => {
    const commands = (choice: "claudeCode" | "codex" | "geminiCli") => GUIDES[choice].steps.flatMap((step) => (step.command ? [step.command(URL)] : []));
    expect(commands("claudeCode")).toEqual([`claude mcp add --transport http --scope user ${SERVER_NAME} ${URL}`, `claude mcp login ${SERVER_NAME}`]);
    expect(commands("codex")).toEqual([`codex mcp add ${SERVER_NAME} --url ${URL}`, `codex mcp login ${SERVER_NAME}`]);
    expect(commands("geminiCli")).toEqual([`gemini mcp add --transport http --scope user ${SERVER_NAME} ${URL}`, `/mcp auth ${SERVER_NAME}`]);
    expect(GUIDES.geminiCli.steps[2]?.lines[0]).toContain("„gemini“");
    expect(GUIDES.geminiCli.steps[2]?.aside).toBeUndefined();
    for (const choice of ["claudeCode", "codex"] as const) {
      expect(GUIDES[choice].steps[2]?.lines[0]).toBe("Füge auch diesen Befehl im Terminal ein und drücke Enter.");
      expect(GUIDES[choice].steps[2]?.aside?.label).toBe("Ohne Browser");
    }
  });
  it("formats shell commands with $ and addressLine breaks, and leaves slash commands unprefixed", () => {
    expect(terminalCommandLine(`/mcp auth ${SERVER_NAME}`, URL)).toBe(`/mcp auth ${SERVER_NAME}`);
    expect(terminalCommandLine(`claude mcp add --transport http ${SERVER_NAME} ${URL}`, URL)).toBe(
      `$ claude mcp add --transport http ${SERVER_NAME} ${addressLine(URL)}`,
    );
  });
});

describe("createRenewalGate", () => {
  it("runs one slow renewal at a time and tells a second call before re-render not to advance", async () => {
    const gate = createRenewalGate();
    let calls = 0;
    let finish!: (ok: boolean) => void;
    const first = gate.run(() => {
      calls += 1;
      return new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    });
    expect(gate.busy()).toBe(true);
    const second = await gate.run(async () => {
      calls += 1;
      return true;
    });
    expect(second).toBe(false);
    expect(calls).toBe(1);
    expect(gate.busy()).toBe(true);
    finish(true);
    expect(await first).toBe(true);
    expect(gate.busy()).toBe(false);
    expect(
      await gate.run(async () => {
        calls += 1;
        return false;
      }),
    ).toBe(false);
    expect(calls).toBe(2);
    expect(gate.busy()).toBe(false);
  });
});
