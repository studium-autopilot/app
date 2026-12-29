import { describe, expect, it } from "vitest";
import {
  ASSISTANT_CHOICES,
  choiceNamed,
  codeTroubles,
  computerMessage,
  GUIDES,
  OPTIONAL_CHOICES,
  STANDARD_CHOICES,
  stepsOf,
} from "./assistantGuide";
import { claudeLink } from "./assistantGuideApps";
import { SERVER_NAME } from "./assistantGuideTools";
import type { GuideStep } from "./assistantGuideTypes";
import type { Shot } from "./assistantShots";
import {
  createRenewalGate,
  guidePosition,
  guideTitle,
  type GuidePage,
  needsComputer,
  placeLine,
  terminalCommandLine,
} from "./assistantSteps";
import { addressLine } from "./sourceText";

const URL = "https://mcp.example/mcp";

/** Every way through the guide: each assistant's own and, where it has one, the way by hand. */
const WAYS = ASSISTANT_CHOICES.flatMap((choice) =>
  [false, true]
    .filter((byHand) => !byHand || GUIDES[choice].byHand)
    .map((byHand) => ({ name: byHand ? `${choice} by hand` : choice, choice, steps: stepsOf(choice, byHand) })),
);

describe("guidePosition", () => {
  it("counts the choice, the consent while the device has no link, one page per step and the code", () => {
    const claude = stepsOf("claude", false);
    expect(guidePosition({ kind: "consent" }, true, claude)).toEqual({ index: 2, count: 5 });
    expect(guidePosition({ kind: "step", n: 1 }, true, claude)).toEqual({ index: 3, count: 5 });
    expect(guidePosition({ kind: "code" }, true, claude)).toEqual({ index: 5, count: 5 });
    expect(guidePosition({ kind: "step", n: 2 }, false, stepsOf("claudeCode", false))).toEqual({ index: 3, count: 5 });
    expect(guidePosition({ kind: "code" }, false, stepsOf("claude", true))).toEqual({ index: 5, count: 5 });
  });

  it("never names a total that changes: none at the choice, one and the same on every page after it", () => {
    for (const needsConsent of [true, false])
      for (const { name, steps } of WAYS) {
        const pages: GuidePage[] = [
          ...(needsConsent ? [{ kind: "consent" } as const] : []),
          ...steps.map((_, i) => ({ kind: "step", n: i + 1 }) as const),
          { kind: "code" },
        ];
        const places = pages.map((page) => guidePosition(page, needsConsent, steps));
        expect(places, name).toEqual(pages.map((_, i) => ({ index: i + 2, count: pages.length + 1 })));
        // Coming back to it, with an assistant still chosen, too.
        expect(guidePosition({ kind: "pick" }, needsConsent, steps), name).toBeNull();
      }
  });
});

describe("guideTitle", () => {
  it("says on each page what the student does there", () => {
    expect(guideTitle({ kind: "pick" }, [])).toBe("Welchen Assistenten nutzt du?");
    expect(guideTitle({ kind: "step", n: 1 }, stepsOf("claude", false))).toBe("Füge Studium Autopilot hinzu");
    expect(guideTitle({ kind: "step", n: 1 }, stepsOf("claude", true))).toBe("Öffne die Connectoren");
    expect(guideTitle({ kind: "step", n: 1 }, stepsOf("codex", false))).toBe("Öffne das Terminal");
    expect(guideTitle({ kind: "code" }, stepsOf("chatgpt", false))).toBe("Bestätige die Verbindung");
  });
});

describe("where a step happens", () => {
  it("sends the student to a computer only for an assistant that needs one, and never from the computer itself", () => {
    expect(placeLine(GUIDES.claude.place, "in Claude", "iPhone")).toBe("Auf diesem iPhone, in Claude");
    expect(placeLine(GUIDES.claude.place, "in Claude", "Android")).toBe("Auf diesem Gerät, in Claude");
    expect(placeLine(GUIDES.chatgpt.place, "auf chatgpt.com", "iPad")).toBe("Am Computer, auf chatgpt.com");
    expect(placeLine(GUIDES.chatgpt.place, "auf chatgpt.com", "PC")).toBe("Auf diesem PC, auf chatgpt.com");
    expect(STANDARD_CHOICES.filter((choice) => needsComputer(GUIDES[choice].place, "iPhone"))).toEqual([
      "chatgpt",
      "gemini",
    ]);
  });

  it("says at the choice what a plan or country can't do", () => {
    // help.openai.com/de-de/articles/12584461 and support.google.com/gemini/answer/17209137, 24.12.2026.
    expect(GUIDES.chatgpt.needs).toContain("Business, Enterprise oder Edu");
    expect(GUIDES.gemini.needs).toContain("USA");
  });
});

describe("the exact page a setup starts on", () => {
  const opened = (step: GuideStep | undefined) => step?.open?.page(URL);

  it("fills Claude's dialog in with its documented install link", () => {
    expect(claudeLink("https://mcp.studium-autopilot.de/mcp")).toBe(
      "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Studium%20Autopilot&connectorUrl=https%3A%2F%2Fmcp.studium-autopilot.de%2Fmcp",
    );
    expect(opened(GUIDES.claude.steps[0])).toBe(claudeLink(URL));
  });

  it("is the page with the form, never the assistant's start page", () => {
    expect(opened(GUIDES.claude.byHand?.[0])).toBe("https://claude.ai/customize/connectors");
    expect(opened(GUIDES.chatgpt.steps[0])).toBe("https://chatgpt.com/plugins");
    expect(opened(GUIDES.gemini.steps[0])).toBe("https://gemini.google.com/apps");
  });

  it("goes to a computer with the name and the address, unless the link carries them", () => {
    expect(computerMessage("claude", claudeLink(URL), URL)).toBe(
      `Studium Autopilot mit Claude verbinden: Öffne am Computer ${claudeLink(URL)}`,
    );
    expect(computerMessage("chatgpt", "https://chatgpt.com/plugins", URL).split("\n")).toEqual([
      "Studium Autopilot mit ChatGPT verbinden: Öffne am Computer",
      "https://chatgpt.com/plugins",
      "Name: Studium Autopilot",
      `Adresse: ${URL}`,
    ]);
  });
});

/** The places a picture marks: fields to fill count as one, as does the box with the button it unlocks. */
function marks(shot: Shot): string[] {
  if (shot.kind === "menu")
    return [...(shot.popover ?? []), ...shot.rows].filter((item) => item.marked).map((item) => item.label ?? "");
  return [
    ...(shot.fields.some((field) => field.marked) ? ["fields"] : []),
    ...(shot.button.marked || shot.check?.marked ? ["button"] : []),
  ];
}

describe("GUIDES", () => {
  it.each(WAYS)(
    "$name: every step says what to do in sentences, and the address reaches the assistant",
    ({ steps }) => {
      for (const step of steps) {
        expect(step.title.length).toBeGreaterThan(0);
        expect(step.lines.length).toBeGreaterThan(0);
        for (const line of [...step.lines, ...(step.after ? [step.after] : [])]) expect(line).toMatch(/\.$/);
      }
      const linked = steps.some((step) => step.open?.page(URL).includes(encodeURIComponent(URL)));
      const copied = steps.some((step) => step.copy?.some((item) => typeof item.value !== "string"));
      const typed = steps.some((step) => step.command?.(URL).includes(URL));
      expect(linked || copied || typed).toBe(true);
    },
  );

  it.each(WAYS.filter(({ choice }) => STANDARD_CHOICES.includes(choice)))(
    "$name: every step says where it happens, shows the screen with one place marked, and has an answer when it goes wrong",
    ({ steps }) => {
      for (const step of steps) {
        expect(step.where).toBeTruthy();
        expect(step.shot && marks(step.shot)).toHaveLength(1);
        expect(step.troubles?.length).toBeGreaterThan(0);
        for (const { question, answer } of step.troubles ?? []) {
          expect(question).toMatch(/\?$/);
          expect(answer).toMatch(/\.$/);
        }
      }
      expect(steps.at(-1)?.after).toContain("eine Seite von Studium Autopilot");
    },
  );

  it("offers the way by hand only where there is one, and an answer for a code that ran out", () => {
    for (const { choice, steps } of WAYS)
      for (const step of steps)
        for (const trouble of step.troubles ?? [])
          if (trouble.action === "byHand") expect(GUIDES[choice].byHand).toBeDefined();
    expect(GUIDES.claude.steps[0]?.troubles?.[0]).toMatchObject({
      question: "Klappt der Link nicht?",
      action: "byHand",
    });
    expect(stepsOf("chatgpt", true)).toBe(GUIDES.chatgpt.steps);
    for (const choice of ASSISTANT_CHOICES)
      expect(codeTroubles(choice).map((trouble) => trouble.question)).toContain("Der Code ist abgelaufen?");
  });

  it("knows a stored assistant by its name and ignores one it doesn't have", () => {
    expect(choiceNamed("claude")).toBe("claude");
    expect(choiceNamed("copilot")).toBeNull();
    expect(choiceNamed("")).toBeNull();
  });

  it("marks only known CIMD clients as approvable in the app", () => {
    for (const choice of ["claude", "chatgpt", "gemini", "claudeCode", "codex", "antigravity"] as const) {
      expect(GUIDES[choice].approvable).toBe(true);
    }
    for (const choice of ["geminiCli", "other"] as const) {
      expect(GUIDES[choice].approvable).toBe(false);
    }
  });

  it("sends a student without Gemini's custom apps to another assistant, never to a terminal tool", () => {
    const answers = GUIDES.gemini.steps.flatMap((step) => step.troubles ?? []).map((trouble) => trouble.answer);
    expect(answers.join(" ")).toContain("Claude oder ChatGPT");
    expect(answers.join(" ")).not.toMatch(/CLI|Terminal/);
  });

  it("keeps standard assistants separate from optional developer/terminal tools", () => {
    expect(STANDARD_CHOICES).toEqual(["claude", "chatgpt", "gemini"]);
    expect(OPTIONAL_CHOICES).toEqual(["claudeCode", "codex", "antigravity", "geminiCli", "other"]);
    expect(ASSISTANT_CHOICES).toEqual([...STANDARD_CHOICES, ...OPTIONAL_CHOICES]);
  });

  it("links only to the vendors' own help and pages over HTTPS", () => {
    for (const { choice, steps } of WAYS) {
      const { help } = GUIDES[choice];
      if (help)
        expect(help.url).toMatch(
          /^https:\/\/(support\.claude\.com|help\.openai\.com|code\.claude\.com|learn\.chatgpt\.com|support\.google\.com|geminicli\.com|antigravity\.google)\//,
        );
      for (const step of steps)
        if (step.open)
          expect(step.open.page(URL)).toMatch(/^https:\/\/(claude\.ai|chatgpt\.com|gemini\.google\.com)\//);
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
