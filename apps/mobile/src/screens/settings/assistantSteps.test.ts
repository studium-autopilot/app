import { describe, expect, it } from "vitest";
import { ASSISTANT_CHOICES, clientHost, codeShot, GUIDES, SERVER_NAME } from "./assistantGuide";
import { guidePages, guidePosition, guideTitle } from "./assistantSteps";

describe("guidePages", () => {
  it("asks for consent only while the device has no link", () => {
    expect(guidePages(true)).toEqual(["pick", "consent", "add", "code"]);
    expect(guidePages(false)).toEqual(["pick", "add", "code"]);
  });

  it("counts a page from 1 among the pages there are", () => {
    expect(guidePosition(guidePages(true), "add")).toEqual({ index: 3, count: 4 });
    expect(guidePosition(guidePages(false), "add")).toEqual({ index: 2, count: 3 });
  });
});

describe("guideTitle", () => {
  it("names the assistant where the connector goes", () => {
    expect(guideTitle("add", "claude")).toBe("In Claude hinzufügen");
    expect(guideTitle("add", "chatgpt")).toBe("In ChatGPT hinzufügen");
    expect(guideTitle("add", "claudeCode")).toBe("In Claude Code hinzufügen");
    expect(guideTitle("add", "other")).toBe("In deinem Assistenten hinzufügen");
  });
});

describe("GUIDES", () => {
  it.each(ASSISTANT_CHOICES)("%s: the picture holds the address, and every number on it is a step under it", (choice) => {
    const add = GUIDES[choice].add;
    if (add.kind === "terminal") {
      expect(add.commands("https://mcp.example/mcp").some((command) => command.includes("https://mcp.example/mcp"))).toBe(true);
      expect(add.commands("https://mcp.example/mcp")).toHaveLength(add.steps.length);
      return;
    }
    const { shot, steps } = add;
    expect(shot.fields.some((field) => typeof field.value !== "string" && field.value.kind === "url")).toBe(true);
    const marks = [...shot.fields.map((field) => field.mark), shot.check?.mark, shot.button.mark].filter((mark) => mark !== undefined);
    for (const mark of marks) expect(mark).toBeLessThanOrEqual(steps.length);
    expect(steps.length).toBeLessThanOrEqual(3);
  });

  it("links only to the vendors' own help over HTTPS", () => {
    for (const choice of ASSISTANT_CHOICES) {
      const help = GUIDES[choice].help;
      if (help) expect(help.url).toMatch(/^https:\/\/(support\.claude\.com|help\.openai\.com|code\.claude\.com|learn\.chatgpt\.com)\//);
    }
  });

  it("gives Claude Code and Codex the commands their CLIs take: add over HTTP for every project, then their own login", () => {
    const url = "https://mcp.example/mcp";
    const claudeCode = GUIDES.claudeCode.add;
    const codex = GUIDES.codex.add;
    if (claudeCode.kind !== "terminal" || codex.kind !== "terminal") throw new Error("not a terminal guide");
    expect(claudeCode.commands(url)).toEqual([`claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`, `claude mcp login ${SERVER_NAME}`]);
    expect(codex.commands(url)).toEqual([`codex mcp add ${SERVER_NAME} --url ${url}`, `codex mcp login ${SERVER_NAME}`]);
    expect(clientHost("claudeCode")).toBe("ein Programm auf deinem Rechner");
  });

  it("draws the sign-in page with the code in its field, naming the client the page names", () => {
    const shot = codeShot(clientHost("claude"));
    expect(shot.title).toBe("Verbinden mit claude.ai");
    expect(shot.fields).toEqual([{ label: "Code aus der App", value: { kind: "code" }, mark: 1 }]);
  });
});
