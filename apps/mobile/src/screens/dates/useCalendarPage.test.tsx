import { publishedCalendar, type IsoDate } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

const state = vi.hoisted(() => ({ today: "2027-03-31" }));
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: state.today }) }));
vi.mock("../../state/store", () => ({ useSnapshotSelector: () => "month", useActions: () => ({}) }));

import { pageStart } from "./calendarScale";
import { useCalendarPage, type CalendarPage } from "./useCalendarPage";

const calendar = publishedCalendar();

/** The page after `act`, drawn again as after a tap; `then` is what changes meanwhile. */
function after(act: (page: CalendarPage) => void, then?: () => void): CalendarPage {
  const seen: CalendarPage[] = [];
  function Probe() {
    const page = useCalendarPage(calendar);
    seen.push(page);
    if (seen.length === 1) {
      act(page);
      then?.();
    }
    return null;
  }
  renderUi(<Probe />);
  const last = seen.at(-1);
  if (!last || seen.length < 2) throw new Error("not drawn again");
  return last;
}

it("the chosen day and the month in sight stay one when midnight moves the calendar's reach", () => {
  state.today = "2027-03-31";
  const page = after(
    (one) => one.select("2025-10-01" as IsoDate),
    () => {
      state.today = "2027-04-01";
    },
  );
  expect(page.selected).toBe("2026-04-01");
  expect(pageStart("month", page.page, state.today as IsoDate)).toBe(page.selected);
  expect([page.year, page.month]).toEqual([2026, 4]);
});

it("counts a day asked for, the same one too, and no swipe", () => {
  state.today = "2026-11-16";
  expect(after((one) => one.toToday()).asked).toBe(1);
  expect(after((one) => one.step(1)).asked).toBe(1);
  const swiped = after((one) => one.swiped(one.page + 1));
  expect([swiped.asked, swiped.selected]).toEqual([0, "2026-12-01"]);
});
