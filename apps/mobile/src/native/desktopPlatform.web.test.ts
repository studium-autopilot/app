import { afterEach, expect, it, vi } from "vitest";
import type { DesktopBridge } from "./desktopBridge";
import { refreshWithoutWindow } from "./desktopPlatform.web";

afterEach(() => void vi.unstubAllGlobals());

function windowsStarts(started: boolean) {
  const calls: string[] = [];
  let open = () => {};
  const background: DesktopBridge["background"] = {
    started,
    keep: async () => undefined,
    onShown: (listener) => {
      open = listener;
      return () => undefined;
    },
    done: async () => void calls.push("done"),
  };
  vi.stubGlobal("studiumDesktop", { version: 1, background });
  let end = (_error?: Error) => {};
  const refresh = () => {
    calls.push("refresh");
    return new Promise<void>((resolve, reject) => (end = (error) => (error ? reject(error) : resolve())));
  };
  refreshWithoutWindow(refresh, async () => void calls.push("shown"));
  return { calls, open: () => open(), end: (error?: Error) => end(error) };
}
const settled = () => new Promise((resolve) => setTimeout(resolve));

it("refreshes once when Windows started the app without a window, and lets it quit afterwards, also after a failure", async () => {
  for (const error of [undefined, new Error("offline")]) {
    const { calls, end } = windowsStarts(true);
    await settled();
    expect(calls).toEqual(["refresh"]);
    end(error);
    await settled();
    expect(calls).toEqual(["refresh", "done"]);
  }
});

it("goes on as at any return when the student opens the app meanwhile", async () => {
  const { calls, open } = windowsStarts(true);
  open();
  await settled();
  expect(calls).toEqual(["refresh", "shown"]);
});

it("does nothing of it when the student started the app", async () => {
  const { calls } = windowsStarts(false);
  await settled();
  expect(calls).toEqual([]);
});
