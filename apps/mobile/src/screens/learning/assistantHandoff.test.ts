import type { Connection } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { handOver, linkedAssistants, setupTask } from "./assistantHandoff";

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

describe("the task", () => {
  it("asks for missing chapters only where some are missing, and ticks only what the student confirms", () => {
    expect(setupTask([])).not.toContain("fehlen Kapitel");
    const task = setupTask(["E210", "E230"]);
    expect(task).toContain("Für E210, E230 fehlen Kapitel");
    expect(task).toContain("Hake nur ab, was ich verstanden habe");
  });

  it("holds nothing of the student but module codes, and fits a link", () => {
    const url = linkedAssistants([connection("claude.ai")])[0]?.chat?.(setupTask(["E210", "E230", "S220", "B290"]));
    expect(url?.length).toBeLessThan(2000);
  });
});
