import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CENTRAL_BASE_URL, CENTRAL_FILE_NAMES, familyOf, type Clock } from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

// The PO checks the store asks for. Economics and European Economics stand in for two POs of one family whose answers the test
// sets: the start leaves European Economics where Economics is held, and the row's choices are those in `allowed`.
const po = vi.hoisted(() => ({
  checked: [] as unknown[][],
  two: ["msc-economics-po2023", "msc-european-economics-po2023"],
  allowed: [] as string[],
}));
vi.mock("@studium-autopilot/core", async (importOriginal) => {
  const core = await importOriginal<typeof Core>();
  type Family = NonNullable<ReturnType<typeof core.familyOf>>;
  const isTwo = (family: Family) => family.pos.some((one) => po.two.includes(one.id));
  return {
    ...core,
    poForStart: (...args: Parameters<typeof core.poForStart>) => {
      po.checked.push(args.slice(0, 4));
      return args[0] === "msc-economics-po2023" ? "msc-european-economics-po2023" : core.poForStart(...args);
    },
    familyOf: (...args: Parameters<typeof core.familyOf>) =>
      po.two.includes(args[0]) ? ({ pos: po.two.map((id) => ({ id })) } as unknown as Family) : core.familyOf(...args),
    poChoices: (...args: Parameters<typeof core.poChoices>) =>
      isTwo(args[0]) ? args[0].pos.filter((one) => po.allowed.includes(one.id)) : core.poChoices(...args),
  };
});

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function liveStore(env: TestEnvironment, requests: string[] = []): AppStoreHandle {
  const store = createAppStore({
    ...env.deps(MONDAY),
    centralGet: async (url) => {
      requests.push(url);
      const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
      return { status: 200, bytes: new Uint8Array(await readFile(join(CENTRAL_DIR, name))) };
    },
  });
  stores.push(store);
  return store;
}

describe("app store actions", () => {
  it("opens Termine on Pflicht and keeps the switch where the student left it, across a start", async () => {
    const env = createTestEnvironment();
    const first = liveStore(env);
    await first.ready;
    expect(first.getSnapshot().settings.datesView).toBe("required");
    await first.actions.settings.setDatesView("all");
    await first.close();
    stores.pop();
    const next = liveStore(env);
    await next.ready;
    expect(next.getSnapshot().settings.datesView).toBe("all");
  });

  it("keeps the design of Heute the student tries, over a restart, as this device's own value", async () => {
    const env = createTestEnvironment();
    const first = liveStore(env);
    await first.ready;
    expect(first.getSnapshot().settings.todayLook).toBeNull();
    await first.actions.settings.setTodayLook("zifferblatt");
    expect(first.getSnapshot().settings.todayLook).toBe("zifferblatt");
    await first.close();
    stores.pop();
    const again = liveStore(env);
    await again.ready;
    expect(again.getSnapshot().settings.todayLook).toBe("zifferblatt");
  });

  it("keeps Heute's login card away once the student put it away, over a restart", async () => {
    const env = createTestEnvironment();
    const store = liveStore(env);
    expect(store.getSnapshot().settings.loginCardPutAway).toBe(false);
    await store.actions.settings.putAwayLoginCard();
    expect(store.getSnapshot().settings.loginCardPutAway).toBe(true);
    await stores.pop()?.close();
    const again = liveStore(env);
    await again.actions.account.refresh();
    expect(again.getSnapshot().settings.loginCardPutAway).toBe(true);
  });

  it("fetches the central data with real checksums, once per run, and only what changed", async () => {
    const env = createTestEnvironment();
    const requests: string[] = [];
    const store = liveStore(env, requests);
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2025/26",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    await Promise.all([store.actions.account.refresh(), store.actions.account.refresh()]);
    expect(requests).toHaveLength(1 + CENTRAL_FILE_NAMES.length);
    expect(store.getSnapshot().connections.central.state).toBe("current");
    // The first start's success read no feed: a login after it still has ILIAS and Alma to load.
    expect(store.getSnapshot().connections.refresh).toMatchObject({
      lastSuccessAt: MONDAY.now(),
      feedsReadAt: { ilias: null, alma: null },
    });
    await store.actions.account.refresh();
    expect(requests).toHaveLength(2 + CENTRAL_FILE_NAMES.length);
    expect(env.errors).toEqual([]);
  });

  it("completes the first start with the PO held then, checked against the final study start in the same write", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    po.checked = [];
    // An Obsidian link answered the programme while the sign-in ran; the completion's start comes from before it.
    await store.actions.study.answerFirstStart({ programme: "msc-economics-po2023", track: "economics" });
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2025/26",
      track: { id: "economics", of: "msc-economics-po2023" },
    });
    expect(po.checked).toEqual([["msc-economics-po2023", "WS 2025/26", "WS 2025/26", "2026-11-09"]]);
    // The programme the start leaves, and the Variante, answered for the PO it left, asked again under the new one.
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-european-economics-po2023",
      studyStart: "WS 2025/26",
      track: "open",
    });
    expect(store.getSnapshot().onboarded).toBe(true);
  });

  it("drops a first start's answer that arrives once the profile is onboarded", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // An Obsidian answer admitted while the completion ran, queued behind it: it would undo the completion's PO check.
    await store.actions.study.answerFirstStart({ programme: "msc-economics-po2023", firstName: "Kim" });
    expect(store.getSnapshot().study.profile.programme).toBeUndefined();
    expect(store.getSnapshot().study.profile.firstName).toBeUndefined();
  });

  it("moves the PO stored when a start edit runs, inside its write, not one a screen showed", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // The programme the row holds by then (as sync brings one); Einstellungen sends the start alone.
    await store.actions.study.updateProfile({ programme: "msc-economics-po2023" });
    po.checked = [];
    await store.actions.study.updateProfile({ studyStart: "WS 2024/25" });
    expect(po.checked).toEqual([["msc-economics-po2023", "WS 2025/26", "WS 2024/25", "2026-11-09"]]);
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-european-economics-po2023",
      studyStart: "WS 2024/25",
    });
  });

  it("moves the newest PO, held without a study start, to the one the first start set in Einstellungen falls under", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // A profile without a start holds the newest PO by default (M.Sc. Advanced Biochemistry PO 2026, from WS 2026/27).
    await store.actions.study.updateProfile({ programme: "msc-advanced-biochemistry-po2026", studyStart: null });
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-advanced-biochemistry-po2026",
      studyStart: null,
    });
    po.checked = [];
    await store.actions.study.updateProfile({ studyStart: "WS 2025/26" });
    expect(po.checked).toEqual([["msc-advanced-biochemistry-po2026", null, "WS 2025/26", "2026-11-09"]]);
    // The start falls under the old PO, which still runs; the newest was no choice of the student's.
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-biochemistry-po2012",
      studyStart: "WS 2025/26",
    });
  });

  it("moves the first start's PO with each start tap from the PO the tap before left, however fast they come", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    const programme = () => store.getSnapshot().study.profile.programme;
    // Start WS 2025/26 on the old PO (M.Sc. Biochemistry PO 2012), its default; PO 2026 runs from WS 2026/27.
    await store.actions.study.answerFirstStart({ programme: "msc-biochemistry-po2012" });
    // Two taps before the first one's write landed: WS 2026/27 moves to PO 2026, and WS 2024/25 moves that back to the old PO.
    // Worked out from the PO the screen still showed (PO 2012), the second tap would keep it as a choice and leave PO 2026 standing.
    await Promise.all([
      store.actions.study.followFirstStart("WS 2025/26", "WS 2026/27"),
      store.actions.study.followFirstStart("WS 2026/27", "WS 2024/25"),
    ]);
    expect(programme()).toBe("msc-biochemistry-po2012");
    // Once onboarded, a tap of the first start is dropped.
    await store.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });
    await store.actions.study.followFirstStart("WS 2024/25", "WS 2027/28");
    expect(programme()).toBe("msc-biochemistry-po2012");
  });

  it("keeps the first start's Variante only under the PO it was answered for, also where the next PO has the same track ids", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    // Erziehungswissenschaft PO 2018 and Soziale Arbeit und Weiterbildung PO 2026 both have adultEducation; PO 2026 from WS 2026/27.
    await store.actions.study.answerFirstStart({ programme: "ba-erziehungswissenschaft-po2018" });
    // The student answered adultEducation for PO 2018, tapped WS 2026/27 and finished before that tap's move came back.
    const tap = store.actions.study.followFirstStart("WS 2025/26", "WS 2026/27");
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "adultEducation", of: "ba-erziehungswissenschaft-po2018" },
    });
    await tap;
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "ba-soziale-arbeit-und-weiterbildung-po2026",
      track: "open",
    });
  });

  it("keeps the first start's Variante answered for the PO the completion stores", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.answerFirstStart({ programme: "ba-soziale-arbeit-und-weiterbildung-po2026" });
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "adultEducation", of: "ba-soziale-arbeit-und-weiterbildung-po2026" },
    });
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "ba-soziale-arbeit-und-weiterbildung-po2026",
      track: "adultEducation",
    });
  });

  it("takes a picked family's PO from the study start stored when the pick is written, not the one the sheet showed", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });
    const biochemistry = familyOf("msc-advanced-biochemistry-po2026");
    if (!biochemistry) throw new Error("no Biochemistry family");
    // The sheet showed WS 2024/25, which falls under PO 2012; a start that sync brought (WS 2026/27, PO 2026) lands first.
    await Promise.all([
      store.actions.study.updateProfile({ studyStart: "WS 2026/27" }),
      store.actions.study.chooseFamily(biochemistry),
    ]);
    expect(store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-advanced-biochemistry-po2026",
      studyStart: "WS 2026/27",
    });
  });

  it("writes the Prüfungsordnung row's choice only while the stored family and start still allow it", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await store.actions.study.updateProfile({ programme: "msc-economics-po2023" });
    const programme = () => store.getSnapshot().study.profile.programme;
    // The start no longer allows the PO the row offered.
    po.allowed = ["msc-economics-po2023"];
    await store.actions.study.choosePo("msc-european-economics-po2023");
    expect(programme()).toBe("msc-economics-po2023");
    po.allowed = [...po.two];
    await store.actions.study.choosePo("msc-european-economics-po2023");
    expect(programme()).toBe("msc-european-economics-po2023");
    // Another family came in (as sync brings one) before the row's choice for the old one ran.
    await store.actions.study.updateProfile({ programme: "msc-accounting-and-finance-po2023" });
    await store.actions.study.choosePo("msc-economics-po2023");
    expect(programme()).toBe("msc-accounting-and-finance-po2023");
  });

  it("enters demo mode after a first start with an interest tapped, which goes with its other answers", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    stores.push(store);
    await store.actions.study.answerFirstStart({ programme: "ecoba-po2023", firstName: "Lena" });
    await store.actions.study.followGroup("studium-generale", true);
    expect(store.getSnapshot().interests.followedGroups).toContain("studium-generale");
    expect(await store.actions.account.saveUniLogin("demo", "x")).toBe("demo");
    expect(store.getSnapshot().demo).toBe(true);
    expect(store.getSnapshot().interests.followedGroups).not.toContain("studium-generale");
  });

  it("refuses demo mode on top of real data, and stores nothing when offline", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await store.actions.study.addTodo({ text: "Bibliotheksausweis verlängern" });
    expect(await store.actions.account.saveUniLogin("demo", "x")).toBe("rejected");
    expect(store.getSnapshot().demo).toBe(false);
    expect(await store.actions.account.saveUniLogin("zxabc01", "secret")).toBe("offline");
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("signs out a login the university rejected", async () => {
    const env = createTestEnvironment();
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await createCredentials(env.secrets).save("zxabc01", "changed-elsewhere");
    const store = createAppStore({
      ...env.deps(MONDAY),
      transport: createDemoTransport({ clock: MONDAY }),
      autoRefresh: false,
    });
    stores.push(store);
    await store.actions.account.refresh();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "rejected", stored: true });
    await store.actions.account.removeUniLogin();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "none", stored: false });
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("leaves demo mode back to the first start, keeping the student's own files", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "demo");
    await store.actions.account.refresh();
    const [moduleFolder = ""] = await readdir(join(env.root, "Documents"));
    await writeFile(join(env.root, "Documents", "Lebenslauf.pdf"), "own file");
    await writeFile(join(env.root, "Documents", moduleFolder, "Mitschrift.pdf"), "own notes");
    await store.actions.account.removeUniLogin();
    expect(store.getSnapshot()).toMatchObject({ onboarded: false, demo: false, todos: [] });
    expect(await env.secrets.get("uni.username")).toBeNull();
    expect((await readdir(join(env.root, "Documents"))).sort()).toEqual(["Lebenslauf.pdf", moduleFolder].sort());
    expect(await readdir(join(env.root, "Documents", moduleFolder))).toEqual(["Mitschrift.pdf"]);
  });
});
