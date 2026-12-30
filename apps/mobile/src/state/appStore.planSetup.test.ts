/**
 * "Wo stehst du?" from the question to the plan and back, and an assistant that answers it with the student: chapters it made for a
 * module without any (consent 9), the line with Rückgängig, and what stays.
 */
import type { PlanChange } from "@studium-autopilot/connector/client";
import { chapterKey } from "@studium-autopilot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WEB_LIST } from "../native/webConnectorPlan";
import { assistantLine, undoToast } from "../screens/learning/assistantLine";
import { applyPlanChange, undoAssistantChanges } from "../services/assistantChanges";
import { setTick } from "../services/planActions";
import { closeDevices, mathe } from "../services/testing/cardsDevice";
import { joinParts } from "../ui/text";
import { atConsent, closeStores, DEMO_REFRESH_TEST_MS, linked, MINUTE, type open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);
afterEach(closeDevices);

type Store = Awaited<ReturnType<typeof open>>["store"];
const planOf = (store: Store) => store.getSnapshot().plan;
const module = (store: Store, code: string) => planOf(store).modules.find((m) => m.moduleCode === code);
const shares = (store: Store, code: string) => module(store, code)?.chapters.map((c) => c.share);
const LIST = { text: "1 Spiele\n2 Märkte\n3 Auktionen", source: "nach Vorlesungswochen" };

describe("the Lernplan's setup", () => {
  it("stores where the student stands, plans the rest from this week, and undoes all of it", async () => {
    const { store } = await linked("connected");
    const before = planOf(store);
    expect(before.without.map((m) => m.moduleCode)).toContain("E210");
    const undo = await store.actions.learning.setUpPlan({
      modules: [
        { moduleCode: "S100", understood: 4 },
        { moduleCode: "E210", understood: 1, list: LIST },
      ],
    });
    expect(planOf(store)).toMatchObject({ setup: null, stale: false });
    expect(shares(store, "S100")).toEqual([1, 1, 1, 1, 0, 0, 0, 0]);
    expect(shares(store, "E210")).toEqual([1, 0, 0]);
    expect(planOf(store).without.map((m) => m.moduleCode)).not.toContain("E210");
    for (const code of ["S100", "E210"]) {
      expect(
        module(store, code)?.chapters.some((c) => c.share < 1 && c.flags.overdue),
        `${code} starts without a backlog`,
      ).toBe(false);
      expect(module(store, code)?.status.kind).not.toBe("behind");
    }

    await store.actions.learning.undoPlanSetup(undo);
    expect(shares(store, "S100")).toEqual(
      before.modules.find((m) => m.moduleCode === "S100")?.chapters.map((c) => c.share),
    );
    expect(module(store, "E210")).toBeUndefined();
    expect(planOf(store).settings.start).toEqual(before.settings.start);
  });

  it("takes a changed study time along, and back only where nobody changed it since", async () => {
    const { store } = await linked("connected");
    const before = planOf(store).settings.minutes;
    const minutes = before.map(() => 45);
    const setUp = () => store.actions.learning.setUpPlan({ modules: [], minutes });
    await store.actions.learning.undoPlanSetup(await setUp());
    expect(planOf(store).settings.minutes).toEqual(before);
    const undo = await setUp();
    expect(planOf(store).settings.minutes).toEqual(minutes);
    const since = before.map(() => 90);
    await store.actions.learning.setPlanSettings({ minutes: since });
    await store.actions.learning.undoPlanSetup(undo);
    expect(planOf(store).settings.minutes).toEqual(since);
  });

  it("undone, still knows what was understood before the first answer", async () => {
    const { store, advance } = await linked("connected");
    const known = () => module(store, "S100")!.chapters.map((c) => c.known);
    await store.actions.learning.setUpPlan({ modules: [{ moduleCode: "S100", understood: 3 }] });
    advance(MINUTE);
    const fourth = module(store, "S100")!.chapters[3]!;
    await store.actions.learning.setTick("S100", fourth.key, true);
    const before = known();
    expect(before.slice(0, 4)).toEqual([true, true, true, false]);
    advance(MINUTE);
    const undo = await store.actions.learning.setUpPlan({ modules: [{ moduleCode: "S100", understood: 1 }] });
    expect(known().slice(0, 4)).toEqual([true, false, false, false]);
    advance(MINUTE);
    await store.actions.learning.undoPlanSetup(undo);
    expect([known(), shares(store, "S100")?.slice(0, 4)]).toEqual([before, [1, 1, 1, 1]]);
  });

  it("shows every chapter in a week, also one its lecture holds back past the plan's last", async () => {
    const { store } = await linked("connected");
    const text = ["09.11.", "07.12.", "18.01.", "25.01.", "01.02."].map((day) => `Vorlesung ab ${day}`).join("\n");
    await store.actions.learning.setPlanSettings({ sharePercent: 60 });
    await store.actions.learning.setUpPlan({
      modules: [{ moduleCode: "E210", understood: null, list: { text, source: "" } }],
    });
    const { weeks, chapters } = module(store, "E210")!;
    expect(weeks.flatMap((week) => week.chapters)).toEqual(chapters.map((_, i) => i));
  });

  it("leaves a module's ticks alone where the student moved nothing, and a list that is there", async () => {
    const { store } = await linked("connected");
    const before = shares(store, "S100");
    await store.actions.learning.setUpPlan({ modules: [{ moduleCode: "S100", understood: null, list: LIST }] });
    expect(shares(store, "S100")).toEqual(before);
    expect(module(store, "S100")?.own).toBe(false);
  });
});

describe("chapters an assistant made", () => {
  it("come in once with what is understood, shown on the line, and go again with Rückgängig", async () => {
    const { store, clock } = await linked("plan-list");
    await store.actions.connector.checkPlanChanges();
    expect(module(store, "E210")).toMatchObject({ own: true, source: WEB_LIST.source });
    expect(shares(store, "E210")).toEqual([1, 1, 0, 0, 0, 0]);
    expect(assistantLine(store.getSnapshot().assistantChanges, clock.now())).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: joinParts("Kapitel für E210 angelegt", "2 Kapitel abgehakt"),
      undoable: true,
    });
    const outcome = await store.actions.connector.undoAssistantChanges();
    expect(undoToast(outcome)).toBe("Rückgängig gemacht.");
    expect(module(store, "E210")).toBeUndefined();
    expect(planOf(store).without.map((m) => m.moduleCode)).toContain("E210");
  });

  it("stay after Rückgängig once the student ticked one of them", async () => {
    const { store } = await linked("plan-list");
    await store.actions.connector.checkPlanChanges();
    const third = module(store, "E210")!.chapters[2]!;
    await store.actions.learning.setTick("E210", third.key, true);
    const outcome = await store.actions.connector.undoAssistantChanges();
    expect(outcome.listsKept).toBe(1);
    expect(undoToast(outcome)).toBe("Rückgängig gemacht. 1 Kapitelliste hast du seitdem selbst geändert, die bleibt.");
    expect(shares(store, "E210")).toEqual([0, 0, 1, 0, 0, 0]);
  });

  it("are the assistant's again when the setup that changed them is undone: the question stays open", async () => {
    const { store } = await linked("plan-list");
    await store.actions.connector.checkPlanChanges();
    const open = planOf(store).setup;
    const undo = await store.actions.learning.setUpPlan({ modules: [{ moduleCode: "E210", understood: 0 }] });
    await store.actions.learning.undoPlanSetup(undo);
    expect(shares(store, "E210")).toEqual([1, 1, 0, 0, 0, 0]);
    expect(planOf(store).setup).toBe(open);
    const outcome = await store.actions.connector.undoAssistantChanges();
    expect(outcome.listsKept, "nothing in it is the student's").toBeUndefined();
    expect(module(store, "E210")).toBeUndefined();
  });

  it("stay as the student left them, also where that is what the assistant had said", async () => {
    const { store } = await linked("plan-list");
    await store.actions.connector.checkPlanChanges();
    const first = module(store, "E210")!.chapters[0]!;
    await store.actions.learning.setTick("E210", first.key, false);
    await store.actions.learning.setTick("E210", first.key, true);
    const outcome = await store.actions.connector.undoAssistantChanges();
    expect(outcome).toMatchObject({ kept: 1, listsKept: 1 });
    expect(shares(store, "E210")).toEqual([1, 0, 0, 0, 0, 0]);
  });

  it("leave a plan's own chapter as the student decided it again after the assistant ticked it", async () => {
    const { store } = await linked("plan");
    const before = module(store, "S100")!.chapters;
    await store.actions.connector.checkPlanChanges();
    const ticked = module(store, "S100")!.chapters.filter((c, i) => c.share === 1 && before[i]!.share < 1);
    expect(ticked.length).toBeGreaterThan(1);
    const [again, ...others] = ticked;
    await store.actions.learning.setTick("S100", again!.key, false);
    await store.actions.learning.setTick("S100", again!.key, true);
    expect((await store.actions.connector.undoAssistantChanges()).kept).toBe(1);
    const share = (key: string) => module(store, "S100")!.chapters.find((c) => c.key === key)?.share;
    expect(share(again!.key)).toBe(1);
    expect(others.map((c) => share(c.key))).toEqual(others.map(() => 0));
  });

  it("stay once the student worked in them, also after an assistant confirmed that very tick", async () => {
    const { rt, later } = await mathe();
    const semester = "WS 2026/27" as const;
    const send = (id: string, change: Omit<PlanChange, "v">) => {
      later();
      const sent = rt.deps.clock.now();
      return applyPlanChange(
        rt,
        { id, sent, from: null, change: { v: 1, ...change }, late: false },
        (stored) => stored,
      );
    };
    await send("list", { chapterList: { module: "E210", semester, text: LIST.text } });
    const chapter = rt.user.ownLists[0]!.chapters[2]!.id;
    later();
    await setTick(rt, "E210", chapterKey("E210", semester, chapter), true);
    await send("same", { module: "E210", semester, understood: [chapter] });
    expect(rt.user.ticks.map((tick) => tick.origin)).toEqual(["assistant"]);
    expect((await undoAssistantChanges(rt)).listsKept).toBe(1);
    expect(rt.user.ownLists).toHaveLength(1);
  });

  it("never replace the student's own, and the line says so", async () => {
    const { store, clock } = await linked("plan-list");
    const semester = planOf(store).modules[0]!.semester;
    await store.actions.learning.saveChapterList({ moduleCode: "E210", semester, text: LIST.text, source: "" });
    await store.actions.connector.checkPlanChanges();
    expect(module(store, "E210")?.chapters.map((c) => c.title)).toEqual(["Spiele", "Märkte", "Auktionen"]);
    const line = assistantLine(store.getSnapshot().assistantChanges, clock.now());
    expect(line).toMatchObject({ meta: "E210 hatte schon Kapitel, die bleiben", undoable: false });
  });

  it("aren't taken below consent 9", async () => {
    const { store } = await atConsent(await linked("plan-list"), 8);
    await store.actions.connector.checkPlanChanges();
    expect(module(store, "E210")).toBeUndefined();
  });
});
