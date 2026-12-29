import { describe, expect, it } from "vitest";
import { ASSISTANT_CHOICES, GUIDES, OPTIONAL_CHOICES, SERVER_NAME, shotFor, STANDARD_CHOICES } from "./assistantGuide";
import { shotStepNumbers } from "./assistantShots";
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
    for (const choice of ASSISTANT_CHOICES)
      expect(guidePosition({ kind: "pick" }, true, choice).count).toBeLessThanOrEqual(longest + 3);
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
  it.each(ASSISTANT_CHOICES)(
    "%s: every step says what to do in sentences, and the address reaches the assistant",
    (choice) => {
      const guide = GUIDES[choice];
      for (const step of guide.steps) {
        expect(step.title.length).toBeGreaterThan(0);
        expect(step.lines.length).toBeGreaterThan(0);
        for (const line of step.lines) expect(line).toMatch(/\.$/);
      }
      const copied = guide.steps.some((step) => step.copy?.some((item) => typeof item.value !== "string"));
      const typed = guide.steps.some((step) => step.command?.(URL).includes(URL));
      expect(copied || typed).toBe(true);
    },
  );

  it.each(ASSISTANT_CHOICES)("%s: every shot marks only steps there are, and form shots carry the URL", (choice) => {
    const guide = GUIDES[choice];
    const marked = shotStepNumbers(choice);
    for (const n of marked) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(guide.steps.length);
      const shot = shotFor(choice, n);
      expect(shot).not.toBeNull();
      if (shot?.kind === "form") {
        expect(shot.fields.some((field) => typeof field.value !== "string")).toBe(true);
      }
    }
    expect(shotFor(choice, 0)).toBeNull();
  });

  it("provides menu and form screenshots for every UI step of Claude, ChatGPT and Gemini", () => {
    expect(shotFor("claude", 2)?.kind).toBe("menu");
    expect(shotFor("claude", 3)?.kind).toBe("menu");
    expect(shotFor("claude", 4)?.kind).toBe("form");
    expect(shotFor("claude", 5)?.kind).toBe("form");
    expect(shotFor("chatgpt", 2)?.kind).toBe("menu");
    expect(shotFor("chatgpt", 3)?.kind).toBe("menu");
    expect(shotFor("chatgpt", 4)?.kind).toBe("form");
    expect(shotFor("chatgpt", 5)?.kind).toBe("form");
    expect(shotFor("gemini", 2)?.kind).toBe("menu");
    expect(shotFor("gemini", 3)?.kind).toBe("form");
    expect(shotFor("gemini", 4)?.kind).toBe("form");
  });

  it("marks only known CIMD clients as approvable in the app", () => {
    for (const choice of ["claude", "chatgpt", "gemini", "claudeCode", "codex", "antigravity"] as const) {
      expect(GUIDES[choice].approvable).toBe(true);
    }
    for (const choice of ["geminiCli", "other"] as const) {
      expect(GUIDES[choice].approvable).toBe(false);
    }
  });

  it("says at the choice that Gemini's custom apps are US-only, and never sends a student without them to a terminal tool", () => {
    // support.google.com/gemini/answer/17209137: 18+, in the US, English, personal account, History on; added only on the web.
    expect(GUIDES.gemini.where).toContain("USA");
    const lines = GUIDES.gemini.steps.flatMap((step) => step.lines).join(" ");
    expect(lines).toContain("Claude oder ChatGPT");
    expect(lines).not.toMatch(/CLI|Terminal/);
  });

  it("keeps standard assistants separate from optional developer/terminal tools", () => {
    expect(STANDARD_CHOICES).toEqual(["claude", "chatgpt", "gemini"]);
    expect(OPTIONAL_CHOICES).toEqual(["claudeCode", "codex", "antigravity", "geminiCli", "other"]);
    expect(ASSISTANT_CHOICES).toEqual([...STANDARD_CHOICES, ...OPTIONAL_CHOICES]);
  });

  it("links only to the vendors' own help and pages over HTTPS", () => {
    for (const choice of ASSISTANT_CHOICES) {
      const { help, steps } = GUIDES[choice];
      if (help)
        expect(help.url).toMatch(
          /^https:\/\/(support\.claude\.com|help\.openai\.com|code\.claude\.com|learn\.chatgpt\.com|support\.google\.com|geminicli\.com|antigravity\.google)\//,
        );
      for (const step of steps)
        if (step.open) expect(step.open.url).toMatch(/^https:\/\/(claude\.ai|chatgpt\.com|gemini\.google\.com)$/);
    }
  });

  it("gives Claude Code, Codex, Antigravity and Gemini CLI the commands their CLIs take, one per step", () => {
    const commands = (choice: "claudeCode" | "codex" | "antigravity" | "geminiCli") =>
      GUIDES[choice].steps.flatMap((step) => (step.command ? [step.command(URL)] : []));
    expect(commands("claudeCode")).toEqual([
      `claude mcp add --transport http --scope user ${SERVER_NAME} ${URL}`,
      `claude mcp login ${SERVER_NAME}`,
    ]);
    expect(commands("codex")).toEqual([`codex mcp add ${SERVER_NAME} --url ${URL}`, `codex mcp login ${SERVER_NAME}`]);
    expect(commands("antigravity")).toEqual([`agy mcp add --type http ${SERVER_NAME} ${URL}`, "/mcp"]);
    expect(commands("geminiCli")).toEqual([
      `gemini mcp add --transport http --scope user ${SERVER_NAME} ${URL}`,
      `/mcp auth ${SERVER_NAME}`,
    ]);
    expect(GUIDES.antigravity.steps[2]?.lines[0]).toContain("„agy“");
    expect(GUIDES.antigravity.steps[2]?.aside).toBeUndefined();
    // Antigravity's sign-in ends on its own page with a code the terminal asks for (antigravity.google/docs/mcp).
    expect(GUIDES.antigravity.steps[2]?.lines.at(-1)).toContain("Kopiere ihn ins Terminal");
    expect(GUIDES.claudeCode.steps[2]?.lines).toHaveLength(2);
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
