import type { Connection } from "@studium-autopilot/connector/client";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AssistantChange } from "../../state/assistantChanges";
import { assistantOf, enteredSince, handOver, linkedAssistants, setupTask } from "./assistantHandoff";

const connection = (client: string, over: Partial<Connection> = {}): Connection => ({
  id: `grant-${client}-${over.kind ?? "web"}`,
  client,
  kind: "web",
  since: 0,
  refreshed: null,
  new: false,
  ended: null,
  ...over,
});

describe("the assistants the setup can be handed to", () => {
  it("are those the student confirmed and that still hold, each once, those with a chat to open first", () => {
    const found = linkedAssistants([
      connection("localhost", { kind: "local" }),
      connection("claude.ai"),
      connection("claude.ai", { id: "grant-second" }),
      connection("chatgpt.com", { new: true }),
      connection("chatgpt.com", { id: "grant-ended", ended: 1 }),
    ]);
    expect(found.map((assistant) => [assistant.name, assistant.chat !== null])).toEqual([
      ["Claude", true],
      [null, false],
    ]);
  });

  it("open their chat with the task filled in", () => {
    const [claude, chatgpt] = linkedAssistants([connection("claude.ai"), connection("chatgpt.com")]);
    expect(claude?.chat?.("Hallo & los")).toBe("https://claude.ai/new?q=Hallo%20%26%20los");
    expect(chatgpt?.chat?.("Hallo")).toBe("https://chatgpt.com/?q=Hallo");
  });
});

describe("handing the task over", () => {
  const by = (copied: boolean, opens: boolean) => ({
    copy: async () => copied,
    open: () => (opens ? Promise.resolve() : Promise.reject(new Error("no app for it"))),
  });
  const chat = (task: string) => `https://claude.ai/new?q=${task}`;
  it("fails when the task reached neither a chat nor the clipboard, so that nobody waits for an answer", async () => {
    expect(await handOver("Los", null, by(false, true))).toBe("failed");
    expect(await handOver("Los", chat, by(false, false))).toBe("failed");
  });
  it("is the chat where it opens, else the copy to paste", async () => {
    expect(await handOver("Los", chat, by(false, true))).toBe("chat");
    expect(await handOver("Los", chat, by(true, false))).toBe("copied");
    expect(await handOver("Los", null, by(true, true))).toBe("copied");
  });
});

describe("what the assistant entered so far", () => {
  it("is each module once, in the order it came, and nothing from before it was asked or that did nothing", () => {
    const change = (module: string | null, appliedAt: number, over = {}) => ({
      module,
      appliedAt,
      rows: [["k", 0, 1]] as AssistantChange["rows"],
      ...over,
    });
    const changes = [
      change("E210", 60),
      change(null, 50),
      change("B180", 45, { rows: [], broken: true }),
      change("E230", 40, { rows: [], listKept: true as const }),
      change("W310", 35, { rows: [], missing: 1 }),
      change("W320", 32, { rows: [], added: { list: {} } as unknown as AssistantChange["added"] }),
      change("S100", 30),
      change("E210", 20),
      change("B290", 5),
    ];
    expect(enteredSince(changes, 10)).toEqual(["E210", "S100", "W320"]);
  });
});

describe("the task", () => {
  it("asks for missing chapters only where some are missing, and ticks only what the student confirms", () => {
    expect(setupTask([])).not.toContain("fehlen Kapitel");
    const task = setupTask(["E210", "E230"]);
    expect(task).toContain("Für E210, E230 fehlen Kapitel");
    expect(task).toContain("Trag erst nach meiner Antwort ein, und nur, was ich verstanden habe.");
    expect(task.indexOf("Leg dabei die Kapitellisten für E210, E230 an")).toBeGreaterThan(task.indexOf("Trag erst"));
  });

  it("gathers before it asks, and looks at files only where the assistant can", () => {
    expect(setupTask([]).indexOf("Sieh zuerst selbst nach")).toBeLessThan(setupTask([]).indexOf("Ich antworte dir"));
    expect(setupTask([], assistantOf("claude").files)).not.toContain("Ordner auf diesem Computer");
    expect(setupTask([], assistantOf("claudeCode").files)).toContain("Ordner auf diesem Computer");
  });

  it("is the one the connector's eval gives real models (plan-setup-handoff)", () => {
    const cases = readFileSync(new URL("../../../../connector/evals/cases.ndjson", import.meta.url), "utf8");
    expect(cases).toContain(JSON.stringify(setupTask(["E230"])));
  });

  it("holds nothing of the student but module codes, and fits a link", () => {
    const url = linkedAssistants([connection("claude.ai")])[0]?.chat?.(setupTask(["E210", "E230", "S220", "B290"]));
    expect(url?.length).toBeLessThan(2000);
  });
});
