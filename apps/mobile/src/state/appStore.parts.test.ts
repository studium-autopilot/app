/**
 * A degree made of parts through the store (docs/study-model.md › Degrees made of parts): programme, parts and track written
 * together, the composed catalog loaded from them, a part step's pick dropped once the stored first part changed, another
 * programme written alone leaving a single programme, and a B.Ed. from before parts picked again staying one.
 */
import { afterEach, describe, expect, it } from "vitest";
import { familyOf, type Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const BED = "bed-wiwi-po2015";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function store(): AppStoreHandle {
  const handle = createAppStore(createTestEnvironment().deps(MONDAY));
  stores.push(handle);
  return handle;
}

describe("a degree made of parts in the store", () => {
  it("stores the first start's degree with its parts and loads the composed catalog, through the completion's start", async () => {
    const app = store();
    await app.actions.study.answerFirstStart({ programme: BED, parts: [BED] });
    expect(app.getSnapshot().study.catalog.id.startsWith("bed2015:bed-wiwi-po2015")).toBe(true);
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const { profile, catalog } = app.getSnapshot().study;
    expect(profile.programme).toBe(BED);
    expect(profile.parts?.[0]).toBe(BED);
    expect(catalog.composition?.parts[0]?.id).toBe(BED);
    expect(catalog.composition?.missing).toContain("subject");
  });

  it("drops a part step's pick once the stored first part is another programme", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await app.actions.study.updateProfile({ programme: "ecoba-po2023" });
    // The sheet showed the B.Ed.; another device's programme arrived meanwhile.
    await app.actions.study.chooseParts(BED, [BED]);
    expect(app.getSnapshot().study.profile.programme).toBe("ecoba-po2023");
    expect(app.getSnapshot().study.profile.parts).toBeUndefined();
  });

  it("leaves a single programme when another programme is written without parts, and a Variante it lacks open", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // As the Studiengang sheet stores a picked first part; the part step's pick then goes through `chooseParts`.
    await app.actions.study.updateProfile({ programme: BED, parts: [BED] });
    await app.actions.study.chooseParts(BED, [BED]);
    expect(app.getSnapshot().study.catalog.composition?.parts[0]?.id).toBe(BED);
    await app.actions.study.updateProfile({ track: "withThesis" });
    expect(app.getSnapshot().study.profile.track).toBe("withThesis");
    await app.actions.study.updateProfile({ programme: "ecoba-po2023" });
    const { profile, catalog } = app.getSnapshot().study;
    expect(profile.parts).toBeUndefined();
    expect(profile.track).toBe("open");
    expect(catalog.id).toBe("ecoba-po2023");
  });

  it("keeps a B.Ed. from before parts a single programme when Einstellungen picks it again, until the part step's pick", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await app.actions.study.updateProfile({ programme: BED });
    const family = familyOf(BED);
    if (!family) throw new Error("B.Ed. is pickable");
    // The Studiengang sheet stores the pick, then opens its part step; the student dismisses it there.
    await app.actions.study.chooseFamily(family);
    expect(app.getSnapshot().study.profile.parts).toBeUndefined();
    expect(app.getSnapshot().study.catalog.id).toBe(BED);
    // "Mein Fach fehlt" is the student's choice of the degree made of parts.
    await app.actions.study.chooseParts(BED, [BED]);
    expect(app.getSnapshot().study.catalog.composition?.missing).toContain("subject");
    // Picked again once it is one, it keeps its parts.
    await app.actions.study.chooseFamily(family);
    expect(app.getSnapshot().study.catalog.composition?.parts[0]?.id).toBe(BED);
  });

  it("changes Part 2's Prüfungsordnung via choosePartPo only when the stored family and studyStart allow it", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2020/21", track: "open" });
    await app.actions.study.updateProfile({
      programme: BED,
      parts: [BED, "bed-englisch-po2015", "bed-bildungswissenschaften-po2015"],
    });
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe("bed-englisch-po2015");

    // WS 2020/21 allows switching B.Ed. Englisch from PO 2015 to PO 2022.
    await app.actions.study.choosePartPo(1, "bed-englisch-po2022");
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe("bed-englisch-po2022");
    expect(app.getSnapshot().study.catalog.composition?.parts[1]?.id).toBe("bed-englisch-po2022");

    // Wrong family at index 1 is dropped.
    await app.actions.study.choosePartPo(1, "bed-mathematik-po2026");
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe("bed-englisch-po2022");

    // Later studyStart (WS 2024/25) disallows older PO 2015.
    await app.actions.study.updateProfile({ studyStart: "WS 2024/25" });
    await app.actions.study.choosePartPo(1, "bed-englisch-po2015");
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe("bed-englisch-po2022");

    // Out-of-range index is dropped.
    await app.actions.study.choosePartPo(9, "bed-englisch-po2022");
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe("bed-englisch-po2022");
  });

  it("preserves Lehramt thesis-part intent in chooseParts when adding, swapping or removing Part 2", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });

    // Single B.Ed. with thesis in Subject 1 -> adding Part 2 remaps to withThesis+withoutThesis.
    await app.actions.study.updateProfile({ programme: BED, track: "withThesis" });
    await app.actions.study.chooseParts(BED, [BED, "bed-englisch-po2022", "bed-bildungswissenschaften-po2015"]);
    expect(app.getSnapshot().study.profile.track).toBe("withThesis+withoutThesis");

    // Single B.Ed. with thesis in the other subject -> adding Part 2 remaps to withoutThesis+withThesis.
    await app.actions.study.updateProfile({
      programme: BED,
      parts: [BED, "bed-bildungswissenschaften-po2015"],
      track: "withoutThesis",
    });
    await app.actions.study.chooseParts(BED, [BED, "bed-englisch-po2022", "bed-bildungswissenschaften-po2015"]);
    expect(app.getSnapshot().study.profile.track).toBe("withoutThesis+withThesis");

    // Removing Part 2 ("Mein Fach fehlt") remaps withoutThesis+withThesis back to withoutThesis.
    await app.actions.study.chooseParts(BED, [BED, "bed-bildungswissenschaften-po2015"]);
    expect(app.getSnapshot().study.profile.track).toBe("withoutThesis");

    // M.Ed. with thesis in Bildungswissenschaften keeps it in Bildungswissenschaften when Subject 2 is added.
    const MED = "med-wirtschaftswissenschaft-po2018";
    const MED_BIWI = "med-bildungswissenschaften-po2018";
    await app.actions.study.updateProfile({
      programme: MED,
      parts: [MED, MED_BIWI],
      track: "withoutThesis+withThesis",
    });
    await app.actions.study.chooseParts(MED, [MED, "med-englisch-po2018", MED_BIWI]);
    expect(app.getSnapshot().study.profile.track).toBe("withoutThesis+withoutThesis+withThesis");
  });

  it("clears parts explicitly when chooseFamily switches from a composed degree to a single programme", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });
    await app.actions.study.updateProfile({
      programme: BED,
      parts: [BED, "bed-englisch-po2022", "bed-bildungswissenschaften-po2015"],
    });
    const ecoba = familyOf("ecoba-po2023");
    if (!ecoba) throw new Error("EcoBA is pickable");
    await app.actions.study.chooseFamily(ecoba);
    expect(app.getSnapshot().study.profile.programme).toBe("ecoba-po2023");
    expect(app.getSnapshot().study.profile.parts).toBeUndefined();
  });

  it("checks completeOnboarding's AnsweredTrack.of against the final composed catalog id when Part 2's PO moves", async () => {
    const app = store();
    const hf = "hf-politikwissenschaft-po2019";
    const nfOld = "nf-allgemeine-rhetorik-po2019";
    const nfNew = "nf-allgemeine-rhetorik-po2026";
    await app.actions.study.answerFirstStart({ programme: hf, parts: [hf, nfOld] });
    const oldCatalogId = app.getSnapshot().study.catalog.id;
    // Completing with WS 2026/27 moves nfOld -> nfNew; a track answered for oldCatalogId must reset to open.
    await app.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "standard", of: oldCatalogId },
    });
    expect(app.getSnapshot().study.profile.parts?.[1]).toBe(nfNew);
    expect(app.getSnapshot().study.profile.track).toBe("open");
  });
});
