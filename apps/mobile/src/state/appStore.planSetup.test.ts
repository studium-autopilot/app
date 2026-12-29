/**
 * "Wo stehst du?" from the question to the plan and back, and an assistant that answers it with the student: chapters it made for a
 * module without any (consent 9), the line with Rückgängig, and what stays.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { WEB_LIST } from "../native/webConnectorPlan";
import { assistantLine, undoToast } from "../screens/learning/assistantLine";
import { joinParts } from "../ui/text";
import { atConsent, closeStores, DEMO_REFRESH_TEST_MS, linked, type open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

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
