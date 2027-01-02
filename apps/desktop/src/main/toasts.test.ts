import { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";
import type { Notification, NotificationConstructorOptions } from "electron";
import { routeOfClick } from "./handover";
import { createToasts } from "./toasts";

function windows(outlives = false) {
  const made: { options: NotificationConstructorOptions; events: EventEmitter }[] = [];
  const opened = vi.fn();
  const onFailed = vi.fn();
  const toasts = createToasts({
    outlives,
    create: (options) => {
      const events = new EventEmitter();
      made.push({ options, events });
      return Object.assign(events, { show: () => undefined }) as unknown as Notification;
    },
    opened,
    onFailed,
  });
  return { made, opened, onFailed, toasts };
}

it("shows the page's words as they are, without a sound, and hands the clicked one's page over once", () => {
  const { made, opened, toasts } = windows();
  toasts.show({ title: "Frist morgen", body: "Abgabe 3 in B110 morgen, 12:00", route: "/termine/a" });
  toasts.show({ title: "Neue Unterlagen", body: "3 neue Unterlagen in B110", route: "/unterlagen/neu" });
  expect(made[0]?.options).toEqual({ title: "Frist morgen", body: "Abgabe 3 in B110 morgen, 12:00", silent: true });
  expect(toasts.takeOpened()).toBeNull();
  made[1]?.events.emit("click");
  // Windows can report one click twice: through the notification and through the app's activator.
  made[1]?.events.emit("click");
  expect(opened).toHaveBeenCalledTimes(1);
  expect(toasts.takeOpened()).toBe("/unterlagen/neu");
  expect(toasts.takeOpened()).toBeNull();
});

it("opens the page of a reminder Windows showed while the app was closed", () => {
  const { opened, toasts } = windows();
  toasts.clicked("/termine/a");
  expect(opened.mock.calls).toEqual([["/termine/a"]]);
  expect(toasts.takeOpened()).toBe("/termine/a");
  expect(toasts.takeOpened()).toBeNull();
});

it("names the page in a notification that stays after the app quit, with every character of its words", () => {
  const { made, opened, toasts } = windows(true);
  toasts.show({ title: "Neu in <B110>", body: 'Skript "A & B"', route: "/unterlagen/neu" });
  const xml = made[0]?.options.toastXml ?? "";
  expect(routeOfClick(/launch="([^"]*)"/.exec(xml)?.[1] ?? "")).toBe("/unterlagen/neu");
  expect(xml).toContain("<text>Neu in &#60;B110&#62;</text><text>Skript &#34;A &#38; B&#34;</text>");
  // Windows reports the click by itself.
  made[0]?.events.emit("click");
  expect(opened).not.toHaveBeenCalled();
});

it("tells Windows' reason when one couldn't be shown, without its words", () => {
  const { made, onFailed, toasts } = windows();
  toasts.show({ title: "Frist morgen", body: "Abgabe 3 in B110", route: "/termine/a" });
  made[0]?.events.emit("failed", {}, "Settings prevent the notification from being delivered.");
  expect(onFailed.mock.calls).toEqual([["Settings prevent the notification from being delivered."]]);
});
