import type { Connection } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { connectionAlertQueue, type AlertAnswer } from "./connectionAlertQueue";

const connection = (id: string, extra: Partial<Connection> = {}): Connection => ({
  id,
  client: "claude.ai",
  kind: "web",
  since: 0,
  refreshed: null,
  new: true,
  ended: null,
  ...extra,
});

function queue(serverEnds: boolean | "throws") {
  const shown: string[] = [];
  const told: string[] = [];
  let answer: ((choice: AlertAnswer) => void) | null = null;
  const alerts = connectionAlertQueue({
    show: (next, answered) => {
      shown.push(next.id);
      answer = answered;
    },
    end: async () => {
      if (serverEnds === "throws") throw new Error("database");
      return serverEnds;
    },
    confirm: async () => undefined,
    tell: (text) => void told.push(text),
    showNotice: () => undefined,
    noticeRead: async () => undefined,
  });
  const choose = async (choice: AlertAnswer) => {
    answer?.(choice);
    answer = null;
    await new Promise((settle) => setTimeout(settle, 0));
  };
  return { alerts, shown, told, choose };
}

describe("connectionAlertQueue (security revoke guard)", () => {
  it("asks once per new connection in turn and stops once ended on the server", async () => {
    const { alerts, shown, told, choose } = queue(true);
    const listed = [connection("a"), connection("b"), connection("c", { new: false })];
    alerts.offer(listed);
    alerts.offer(listed);
    expect(shown).toEqual(["a"]);
    await choose("confirm");
    alerts.offer(listed);
    await choose("end");
    alerts.offer(listed);
    expect(shown).toEqual(["a", "b"]);
    expect(told).toEqual([]);
  });

  it("notifies and re-asks on the next listing when revoking fails or throws", async () => {
    for (const mode of [false, "throws"] as const) {
      const { alerts, shown, told, choose } = queue(mode);
      alerts.offer([connection("a")]);
      await choose("end");
      expect(told).toHaveLength(1);
      alerts.offer([connection("a")]);
      expect(shown).toEqual(["a", "a"]);
    }
  });
});
