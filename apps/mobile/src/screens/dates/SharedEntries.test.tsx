import type { EventState, StudyEvent } from "@studium-autopilot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, testEnv, textOf, type UiNode } from "../../ui/testing/renderUi";

const opened: string[] = [];
const toasts: { text: string; action?: { label: string; onPress: () => void } }[] = [];
const app = vi.hoisted(() => ({ snapshot: {} as object, actions: {} as object }));

vi.mock("react-native", async () => {
  const { rnMocks } = await import("../../ui/testing/rnMocks");
  return { ...rnMocks.reactNative, Linking: { openURL: async (url: string) => void opened.push(url) } };
});
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../model/useNow", async () => {
  const { TODAY } = await import("../../services/testing/sharedWindows");
  const { NOW } = await import("../../services/testing/planData");
  return { useNow: () => ({ today: TODAY, now: { date: TODAY, minute: 600 }, ms: NOW }) };
});
vi.mock("../settings/deviceWord", () => ({ deviceWord: () => "iPhone" }));
vi.mock("../../ui", async (original) => ({
  ...(await original<object>()),
  useToast: () => (toast: (typeof toasts)[number]) => void toasts.push(toast),
}));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useActions: () => app.actions,
  useSnapshotSelector: <T,>(select: (snapshot: object) => T) => select(app.snapshot),
}));

import { groupDepartmentsOf, registrations } from "@studium-autopilot/core";
import { planNotifications } from "../../services/notificationPlan";
import { notificationText } from "../../services/notificationText";
import { NOW } from "../../services/testing/planData";
import { GROUPS, study, ticked, TODAY, window } from "../../services/testing/sharedWindows";
import { EventDetailScreen } from "./EventDetailScreen";

const history = window("pruefungsamt-geschichte", "Geschichte", { sourceText: "Rundmail", checkedOn: "2026-11-02" });
const politics = window("pruefungsamt-politik", "Politikwissenschaft");
const sport = window("pruefungsamt-sport", "Sport");

/** The app around the page: a tick or hiding is stored per entry, and every reading builds the student's dates anew. */
function student(central: StudyEvent[], departments: string[], stored: EventState[] = []) {
  const states = new Map(stored.map((state) => [state.eventId, state]));
  const data = () => study(central, departments, [...states.values()]);
  app.actions = {
    study: {
      setEventState: async (id: string, patch: Partial<EventState>) => {
        states.set(id, { ...(states.get(id) ?? { eventId: id, done: false, hidden: false, updatedAt: 0 }), ...patch });
      },
    },
  };
  const named = (nodes: UiNode[], what: string) =>
    nodes.filter((node) => String(node.props.accessibilityLabel ?? cleanText(textOf(node))).startsWith(what));
  const page = (id: string) => {
    const interests = { groups: GROUPS, groupDepartments: groupDepartmentsOf(GROUPS) };
    app.snapshot = { study: data(), interests, courseGroups: [], enrollments: null };
    const tree = renderUi(<EventDetailScreen />, { params: { id } });
    const switches = tree.findAllByRole("switch");
    const ticks = switches.map((node) => [
      String(node.props.accessibilityLabel ?? cleanText(textOf(node))).replace(/, (offen|abgehakt).*$/, ""),
      (node.props.accessibilityState as { checked: boolean }).checked,
    ]);
    const title = cleanText(textOf(tree.findByRole("header")));
    const tap = async (what: string) => {
      const [node, ...more] = named([...switches, ...tree.findAllByRole("button")], what);
      expect(node, what).toBeDefined();
      expect(more, what).toEqual([]);
      press(node as UiNode);
      await new Promise((done) => setTimeout(done));
    };
    return { title, ticks, tap, text: cleanText(tree.text()) };
  };
  const rings = () => planNotifications(data(), TODAY, NOW).map((one) => notificationText(one).body);
  const rows = () => registrations(data(), TODAY, { horizon: "2027-03-31" }).map((row) => row.event.title);
  return { page, rings, rows };
}

const ringing = (title: string) => ["ab heute", "bis Mo 18.01.", "bis morgen"].map((when) => `${title}: ${when}`);
const both = "Prüfungsanmeldung Geschichte und Politikwissenschaft WS 2026/27";
const three = "Prüfungsanmeldung Geschichte, Politikwissenschaft und Sport WS 2026/27";
const backed = () => testEnv.backed;

beforeEach(() => {
  opened.length = 0;
  toasts.length = 0;
});

describe("the page of an exam registration several subjects share", () => {
  it("ticks one subject and leaves the other its row and every reminder", async () => {
    const app = student([history, politics], ["geschichte", "politik"]);
    const before = app.page(history.id);
    expect(before.title).toBe(both);
    expect(before.ticks).toEqual([
      ["Erledigt, Geschichte", false],
      ["Erledigt, Politikwissenschaft", false],
    ]);
    expect(app.rings()).toEqual(ringing(both));

    await before.tap("Erledigt, Geschichte");
    expect(app.rings()).toEqual(ringing(politics.title));
    expect(app.rows()).toEqual([history.title, politics.title]);
    // The same page, from either row.
    for (const id of [history.id, politics.id]) {
      const after = app.page(id);
      expect(after.title).toBe(both);
      expect(after.ticks).toEqual([
        ["Erledigt, Geschichte", true],
        ["Erledigt, Politikwissenschaft", false],
      ]);
    }
    // Undone, or the second ticked too, with one tap each.
    await app.page(history.id).tap("Erledigt, Geschichte");
    expect(app.rings()).toEqual(ringing(both));
    await app.page(history.id).tap("Erledigt, Geschichte");
    await app.page(history.id).tap("Erledigt, Politikwissenschaft");
    expect(app.rings()).toEqual([]);
    expect(app.page(politics.id).title).toBe(both);
  });

  it("holds still with three subjects, whichever is ticked", async () => {
    for (const opener of [history, politics, sport]) {
      const app = student([history, politics, sport], ["geschichte", "politik", "sport"]);
      await app.page(opener.id).tap("Erledigt, Geschichte");
      expect(app.rings()).toEqual(ringing("Prüfungsanmeldung Politikwissenschaft und Sport WS 2026/27"));
      await app.page(opener.id).tap("Erledigt, Sport");
      expect(app.rings()).toEqual(ringing(politics.title));
      const page = app.page(opener.id);
      expect(page.title).toBe(three);
      expect(page.ticks).toEqual([
        ["Erledigt, Geschichte", true],
        ["Erledigt, Politikwissenschaft", false],
        ["Erledigt, Sport", true],
      ]);
    }
  });

  it("hides one subject, says which, brings back only that one, and closes with the last", async () => {
    const app = student([history, politics, sport], ["geschichte", "politik", "sport"]);
    await app.page(history.id).tap("Ausblenden, Politikwissenschaft");
    // After every hiding: the next page starts the count anew.
    expect(backed()).toBe(0);
    await app.page(history.id).tap("Ausblenden, Geschichte");
    expect(backed()).toBe(0);
    expect(toasts.map((toast) => toast.text)).toEqual([
      "Politikwissenschaft ausgeblendet.",
      "Geschichte ausgeblendet.",
    ]);
    // The page's own subject is hidden: it stays with the one left, which looks like any date.
    const left = app.page(history.id);
    expect([left.title, left.ticks.length]).toEqual([sport.title, 1]);
    expect(app.rings()).toEqual(ringing(sport.title));

    toasts[1]?.action?.onPress();
    const back = app.page(history.id);
    expect(back.title).toBe("Prüfungsanmeldung Geschichte und Sport WS 2026/27");
    await back.tap("Ausblenden, Geschichte");
    expect(backed()).toBe(0);
    await app.page(history.id).tap("Ausblenden");
    expect(backed()).toBe(1);
    expect(toasts.at(-1)?.text).toBe("Ausgeblendet.");
    expect(app.rows()).toEqual([]);
  });

  it("shows each subject's own text, source, note and page", async () => {
    const noted = ticked(politics, { note: "Beim Prüfungsamt nachfragen" });
    const app = student([history, politics], ["geschichte", "politik"], [noted]);
    const page = app.page(politics.id);
    const [, first, second] = page.text.split("Text für ");
    expect(first).toMatch(/^Geschichte\.Zentrale Daten · .*Quelle: Rundmail · geprüft 02\.11\.2026/);
    expect(first).not.toContain("Notiz");
    expect(second).toMatch(/^Politikwissenschaft\.Notiz: Beim Prüfungsamt nachfragenZentrale Daten/);
    expect(second).not.toContain("Rundmail");
    await page.tap("Quelle öffnen, Geschichte");
    await page.tap("Quelle öffnen, Politikwissenschaft");
    expect(opened).toEqual([history.sourceUrl, politics.sourceUrl]);
  });

  it("leaves a date of one subject as it was", async () => {
    const app = student([history], ["geschichte"]);
    const page = app.page(history.id);
    expect(page.title).toBe(history.title);
    expect(page.text).toMatch(/ErledigtoffenAusblendenQuelle öffnenZentrale Daten · .*geprüft 02\.11\.2026$/);
    await page.tap("Erledigt");
    expect(app.rings()).toEqual([]);
    await app.page(history.id).tap("Ausblenden");
    expect([toasts[0]?.text, backed()]).toEqual(["Ausgeblendet.", 1]);
  });
});
