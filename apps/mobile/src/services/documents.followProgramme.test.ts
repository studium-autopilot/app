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
const GROUP = { refId: "9001", title: "M13 Peace Education, Tutorial 1", description: "", heading: "Wintersemester 2026/27" };

const runtimes: Runtime[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** A runtime on EcoBA whose ILIAS memberships page listed `GROUP`, with the launch's first documents view built. */
async function runtimeWithGroup(): Promise<Runtime> {
  const env = createTestEnvironment();
  const deps = () => env.deps({ now: () => T0 });
  await closeRuntime(await openRuntime(deps(), publishedCalendar(), () => undefined));
  const db = openNodeDb(env.dbPath);
  try {
    await db.run("INSERT INTO doc_group (ref_id, data) VALUES (?, ?)", [GROUP.refId, JSON.stringify(GROUP)]);
  } finally {
    await db.close();
  }
  const rt = await openRuntime(deps(), publishedCalendar(), () => undefined);
  runtimes.push(rt);
  await refreshDocumentsView(rt);
  return rt;
}

const modules = (rt: Runtime) => rt.iliasMemberships.map((membership) => membership.moduleCode);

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

  it("reads the groups again when the programme is followed once more after a build that failed", async () => {
    const rt = await runtimeWithGroup();
    vi.spyOn(rt.documentStore, "groups").mockRejectedValueOnce(new Error("disk I/O error"));
    rt.user = { ...rt.user, profile: { ...rt.user.profile, programme: PIR } };
    await expect(followProgramme(rt)).rejects.toThrow("disk I/O error");
    expect(modules(rt)).toEqual([]);
    // The catalog is PIR's already: the next follow (another write, a merge) still reads the groups with it.
    await followProgramme(rt);
    expect(modules(rt)).toEqual(["PIR-M13"]);
  });
});
