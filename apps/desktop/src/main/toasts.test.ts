import { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";
import type { Notification, NotificationConstructorOptions } from "electron";
import { createToasts } from "./toasts";

function windows(startedWith: string | null = null) {
  const made: { options: NotificationConstructorOptions; events: EventEmitter }[] = [];
  const opened = vi.fn();
  const onFailed = vi.fn();
  const toasts = createToasts({
    create: (options) => {
      const events = new EventEmitter();
      made.push({ options, events });
      return Object.assign(events, { show: () => undefined }) as unknown as Notification;
    },
    opened,
    onFailed,
    startedWith,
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

it("hands a link's page over as a clicked notification's: the one that started the app without calling the window, a later one with it", () => {
  const { opened, toasts } = windows("/termine");
  expect(toasts.takeOpened()).toBe("/termine");
  expect(opened).not.toHaveBeenCalled();
  toasts.open("/studium/B180");
  expect(opened.mock.calls).toEqual([["/studium/B180"]]);
  expect([toasts.takeOpened(), toasts.takeOpened()]).toEqual(["/studium/B180", null]);
});

it("tells Windows' reason when one couldn't be shown, without its words", () => {
  const { made, onFailed, toasts } = windows();
  toasts.show({ title: "Frist morgen", body: "Abgabe 3 in B110", route: "/termine/a" });
  made[0]?.events.emit("failed", {}, "Settings prevent the notification from being delivered.");
  expect(onFailed.mock.calls).toEqual([["Settings prevent the notification from being delivered."]]);
});
