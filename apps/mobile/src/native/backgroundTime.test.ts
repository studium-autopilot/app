/**
 * Our app refresh tells JavaScript that its time is up through expo-background-task's own event, by the name of the notification
 * that library listens for. Nothing in Swift ties the two names together, and with another one a refresh would run on unstopped.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("posts the expiry under the name expo-background-task listens for", () => {
  const library = dirname(createRequire(import.meta.url).resolve("expo-background-task/package.json"));
  const listens = readFileSync(join(library, "ios", "BackgroundTaskModule.swift"), "utf8");
  const ours = readFileSync(
    fileURLToPath(new URL("../../modules/background-time/ios/AppRefreshSubscriber.swift", import.meta.url)),
    "utf8",
  );
  const name = /let onTasksExpired = "(\w+)"/.exec(listens)?.[1];
  expect(name).toBeTruthy();
  expect(/Notification\.Name\("(\w+)"\)/.exec(ours)?.[1]).toBe(name);
  expect(ours).toContain("post(name: expired");
});
