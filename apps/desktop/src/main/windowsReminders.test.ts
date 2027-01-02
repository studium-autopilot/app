import { expect, it, vi } from "vitest";
import type { DesktopReminder } from "@studium-autopilot/bridge";
import { handedOver } from "./handover";
import { createWindowsReminders } from "./windowsReminders";

const reminder = (id: string): DesktopReminder => ({
  id,
  at: Date.UTC(2026, 10, 16, 17),
  title: "Frist morgen",
  body: `Abgabe in ${id} morgen, 12:00`,
  route: `/termine/${id}`,
});

/** `reminders.exe`, each call ending when the test says so. */
function helper() {
  const calls: { command: string; input: string; end(error?: Error): void }[] = [];
  const onError = vi.fn();
  const reminders = createWindowsReminders({
    run: (command, input) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ command, input, end: (error) => (error ? reject(error) : resolve()) });
      }),
    onError,
  });
  const settled = () => new Promise((resolve) => setImmediate(resolve));
  return { calls, onError, reminders, settled };
}

it("hands plans over one after another, so that the last one the page asked for stays", async () => {
  const { calls, reminders, settled } = helper();
  reminders.check();
  const first = reminders.replace([reminder("B110")]);
  const second = reminders.replace([]);
  await settled();
  expect(calls.map((call) => call.command)).toEqual(["settle"]);
  calls[0]?.end();
  await settled();
  expect(calls.map((call) => call.command)).toEqual(["settle", "sync"]);
  expect(JSON.parse(calls[1]?.input ?? "")).toEqual([handedOver(reminder("B110"))]);
  calls[1]?.end();
  await first;
  await settled();
  expect(calls[2]?.input).toBe("[]");
  calls[2]?.end();
  await second;
});

it("lets the app quit only after the last plan is with Windows", async () => {
  const { calls, reminders, settled } = helper();
  expect(reminders.stop()).toBeUndefined();
  const off = reminders.replace([]);
  const quit = vi.fn();
  void Promise.resolve(reminders.stop()).then(quit);
  await settled();
  expect(quit).not.toHaveBeenCalled();
  calls[0]?.end();
  await off;
  await settled();
  expect(quit).toHaveBeenCalledTimes(1);
  expect(reminders.stop()).toBeUndefined();
});

it("tells the page when Windows didn't take the plan, and hands over the next one all the same", async () => {
  const { calls, onError, reminders, settled } = helper();
  const refused = new Error("helper failed");
  const first = expect(reminders.replace([reminder("B110")])).rejects.toBe(refused);
  const second = reminders.replace([reminder("B120")]);
  await settled();
  calls[0]?.end(refused);
  await first;
  await settled();
  expect(onError.mock.calls).toEqual([[refused]]);
  calls[1]?.end();
  await second;
});
