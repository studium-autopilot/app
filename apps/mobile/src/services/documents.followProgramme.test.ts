import { afterEach, describe, expect, it, vi } from "vitest";
import { publishedCalendar } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import { followProgramme, refreshDocumentsView } from "./documents";
import { openRuntime } from "./openRuntime";
import type { Runtime } from "./runtime";
import { closeRuntime } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

/** Monday 16 November 2026, 14:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 16, 13, 0);
const PIR = "ma-peace-research-and-international-relations-po2024";
// A group the crawl never reached (no container row): its module comes from its title, read with the student's catalog.
const GROUP = {
  refId: "9001",
  title: "M13 Peace Education, Tutorial 1",
  description: "",
  heading: "Wintersemester 2026/27",
};

const runtimes: Runtime[] = [];
const reported: Array<[string, string]> = [];
afterEach(async () => {
  vi.restoreAllMocks();
  reported.splice(0);
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** A runtime on EcoBA whose ILIAS memberships page listed `GROUP`, with the launch's first documents view built unless not. */
async function runtimeWithGroup({ built = true } = {}): Promise<Runtime> {
  const env = createTestEnvironment();
  const deps = () => env.deps({ now: () => T0 });
  await closeRuntime(await openRuntime(deps(), publishedCalendar(), () => undefined));
  const db = openNodeDb(env.dbPath);
  try {
    await db.run("INSERT INTO doc_group (ref_id, data) VALUES (?, ?)", [GROUP.refId, JSON.stringify(GROUP)]);
  } finally {
    await db.close();
  }
  const onError = (error: unknown, step: string) =>
    void reported.push([step, error instanceof Error ? error.message : String(error)]);
  const rt = await openRuntime({ ...deps(), onError }, publishedCalendar(), () => undefined);
  runtimes.push(rt);
  if (built) await refreshDocumentsView(rt);
  return rt;
}

const modules = (rt: Runtime) => rt.docs.iliasMemberships.map((membership) => membership.moduleCode);

describe("followProgramme", () => {
  it("resolves only once a view built with the new catalog landed, though another action's build replaced its own", async () => {
    const rt = await runtimeWithGroup();
    expect(modules(rt)).toEqual([]);
    rt.user = { ...rt.user, profile: { ...rt.user.profile, programme: PIR } };
    const following = followProgramme(rt);
    const other = refreshDocumentsView(rt);
    await following;
    expect(modules(rt)).toEqual(["PIR-M13"]);
    await other;
  });

  it("lets two programme changes at once wait for the same build instead of replacing each other's", async () => {
    const rt = await runtimeWithGroup();
    rt.user = { ...rt.user, profile: { ...rt.user.profile, programme: PIR } };
    await Promise.all([followProgramme(rt), followProgramme(rt)]);
    expect(modules(rt)).toEqual(["PIR-M13"]);
  });

  it("reports a build that failed, and reads the groups again when the programme is followed once more", async () => {
    const rt = await runtimeWithGroup();
    vi.spyOn(rt.docs.store, "groups").mockRejectedValueOnce(new Error("disk I/O error"));
    rt.user = { ...rt.user, profile: { ...rt.user.profile, programme: PIR } };
    // The profile is written by then: the follow reports the failure instead of failing the action that wrote it.
    await followProgramme(rt);
    expect([modules(rt), reported]).toEqual([[], [["documents", "disk I/O error"]]]);
    // The catalog is PIR's already: the next follow (another write, a merge) still reads the groups with it.
    await followProgramme(rt);
    expect(modules(rt)).toEqual(["PIR-M13"]);
  });

  it("builds again with the current catalog when the programme changed back while a build read the groups", async () => {
    const rt = await runtimeWithGroup();
    const ecoba = rt.user;
    rt.user = { ...ecoba, profile: { ...ecoba.profile, programme: PIR } };
    const toPir = followProgramme(rt);
    const building = rt.docs.building?.done;
    // Back to EcoBA before PIR's build landed: the view on hand is EcoBA's, so this follow has nothing to wait for.
    rt.user = ecoba;
    await followProgramme(rt);
    await building;
    expect([rt.docs.viewCatalog === rt.catalog, modules(rt)]).toEqual([true, []]);
    await toPir;
  });

  it("builds the launch's first view again when a merge changed the programme while it read the groups", async () => {
    const rt = await runtimeWithGroup({ built: false });
    const first = refreshDocumentsView(rt);
    rt.user = { ...rt.user, profile: { ...rt.user.profile, programme: PIR } };
    // No view has landed yet, so the follow builds nothing: the launch's build is the one to read the new catalog.
    await followProgramme(rt);
    await first;
    expect(modules(rt)).toEqual(["PIR-M13"]);
  });
});
