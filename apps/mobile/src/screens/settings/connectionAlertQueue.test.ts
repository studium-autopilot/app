import type { Connection } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { connectionAlertQueue, type AlertAnswer } from "./connectionAlertQueue";

const connection = (id: string, extra: Partial<Connection> = {}): Connection => ({ id, client: "claude.ai", kind: "web", since: 0, refreshed: null, new: true, ended: null, ...extra });

/** The queue with a server that ends connections or doesn't, and what the student saw. */
function queue(serverEnds: boolean | "throws") {
  const shown: string[] = [];
  const told: string[] = [];
  const ended: string[] = [];
  const notices = { shown: 0, read: 0 };
  let answer: ((choice: AlertAnswer) => void) | null = null;
  let closeNotice: (() => void) | null = null;
  const alerts = connectionAlertQueue({
    show: (next, answered) => {
      shown.push(next.id);
      answer = answered;
    },
    end: async (id) => {
      ended.push(id);
      if (serverEnds === "throws") throw new Error("database");
      return serverEnds;
    },
    confirm: async () => undefined,
    tell: (text) => void told.push(text),
    showNotice: (read) => {
      notices.shown += 1;
      closeNotice = read;
    },
    noticeRead: async () => void (notices.read += 1),
  });
  const choose = async (choice: AlertAnswer) => {
    answer?.(choice);
    answer = null;
    await new Promise((settle) => setTimeout(settle, 0));
  };
  const readNotice = () => {
    closeNotice?.();
    closeNotice = null;
  };
  return { alerts, shown, told, ended, choose, notices, readNotice };
}

describe("the Neue Verbindung alert", () => {
  it("asks once per connection, one at a time", async () => {
    const { alerts, shown, choose } = queue(true);
    const listed = [connection("a"), connection("b"), connection("c", { new: false })];
    alerts.offer(listed);
    alerts.offer(listed);
    expect(shown).toEqual(["a"]);
    await choose("confirm");
    alerts.offer(listed);
    await choose("end");
    alerts.offer(listed);
    expect(shown).toEqual(["a", "b"]);
  });

  it("says so when Nein, trennen didn't reach the server, and asks again at the next listing", async () => {
    const { alerts, shown, told, ended, choose } = queue(false);
    alerts.offer([connection("a")]);
    await choose("end");
    expect(ended).toEqual(["a"]);
    expect(told).toEqual(["Keine Verbindung zum Server. Versuch es gleich noch einmal."]);
    alerts.offer([connection("a")]);
    expect(shown).toEqual(["a", "a"]);
  });

  it("says so too when ending it threw", async () => {
    const { alerts, shown, told, choose } = queue("throws");
    alerts.offer([connection("a")]);
    await choose("end");
    expect(told).toHaveLength(1);
    alerts.offer([connection("a")]);
    expect(shown).toEqual(["a", "a"]);
  });

  it("says nothing once the server ended it", async () => {
    const { alerts, shown, told, choose } = queue(true);
    alerts.offer([connection("a")]);
    await choose("end");
    alerts.offer([connection("a")]);
    expect(told).toEqual([]);
    expect(shown).toEqual(["a"]);
  });
});

describe("the notice of what the consent says now", () => {
  it("comes once a launch, after every new connection was asked about, and never over an alert", async () => {
    const { alerts, shown, notices, choose, readNotice } = queue(true);
    alerts.offer([connection("a")], true);
    expect(shown).toEqual(["a"]);
    expect(notices.shown).toBe(0);
    await choose("confirm");
    alerts.offer([connection("a", { new: false })], true);
    expect(notices.shown).toBe(1);
    alerts.offer([connection("b")], true);
    expect(shown).toEqual(["a"]);
    readNotice();
    expect(notices.read).toBe(1);
    alerts.offer([connection("b", { new: false })], true);
    expect(notices.shown).toBe(1);
  });

  it("isn't shown when it isn't due", () => {
    const { alerts, notices } = queue(true);
    alerts.offer([], false);
    alerts.offer([]);
    expect(notices.shown).toBe(0);
  });
});
