import { afterEach, describe, expect, it } from "vitest";
import { chapterKey, ownChapterList, type ChapterList, type Clock } from "@studium-autopilot/core";
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import { loadUserState, storedTicks } from "../../data/userRepo";
import { allRows, putRow } from "../../data/userRows";
import { syncedTx } from "../../data/testing/syncedTx";
import * as plan from "../planActions";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number, clock: Clock): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

/** What every device holds of `kind`, the same everywhere once they have read each other's files. */
const rowsOf = async (rt: Runtime, kind: string) => (await allRows(rt.db)).filter((row) => row.kind === kind);

describe("the student's edit over a version from a device whose clock runs a day ahead", () => {
  it("wins on every device, a tick and a deletion alike, and leaves this device's clock where it was (the review's probe)", async () => {
    const cloud = memoryCloud();
    const pad = await device(23, { now: () => T0 + DAY });
    const phone = await device(11, { now: () => T0 });
    await study.addTodo(pad, { text: "vom iPad" });
    await study.addTodo(pad, { text: "auch vom iPad" });
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    // The phone reads back the own state file it just wrote, as every next sync does.
    await runSync(phone, cloud.backend());
    const [first, second] = phone.user.todos.map((todo) => todo.id);
    await study.setTodoDone(phone, first ?? "", true);
    await study.deleteTodo(phone, second ?? "");
    for (let round = 0; round < 3; round++) {
      await runSync(phone, cloud.backend());
      await runSync(pad, cloud.backend());
    }
    const held = (rt: Runtime) => rt.user.todos.map((todo) => [todo.text, todo.done]);
    expect([held(phone), held(pad)]).toEqual([[["vom iPad", true]], [["vom iPad", true]]]);
    expect(await rowsOf(phone, "todo")).toEqual(await rowsOf(pad, "todo"));
    expect(phone.stamper.next(syncedTx(phone.db)).at).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
  });
});

describe("the student's edit of a profile field and an acknowledgment over a device whose clock runs a day ahead", () => {
  const document = (id: string, sha: string): DocumentRow => ({
    id,
    courseId: "1000",
    parentId: "1000",
    type: "file",
    title: id,
    url: "https://x",
    description: "",
    properties: ["pdf"],
    extension: "pdf",
    size: 1,
    modifiedDate: null,
    listing: "",
    position: 0,
    blockTitle: "",
    name: `${id}.pdf`,
    firstSeenAt: 0,
    removedAt: null,
    file: "local",
    downloadStartedAt: null,
    sha256: sha,
    bytes: 1,
    fileModifiedAt: 1,
    fileListing: "",
    downloadedAt: 0,
    oversize: false,
    failures: 0,
    retryAt: 0,
    deletedAt: null,
  });

  it("win on every device, and the phone's clock stays where it was, also after a restart", async () => {
    const cloud = memoryCloud();
    const padClock = { now: () => T0 + DAY };
    const phoneClock = { now: () => T0 };
    const pad = await device(23, padClock);
    const { rt: phone, env } = await raceDevice(11, phoneClock);
    runtimes.push(phone);
    await study.writeProfile(pad, { targetGrade: 1.5, firstName: "Alex" }, "edit");
    await pad.documentStore.putDocument(document("1001", "v1"));
    await markSeen(pad.documentStore, ["1001"], padClock);
    await runSync(pad, cloud.backend());
    await phone.documentStore.putDocument(document("1001", "v1"));
    await runSync(phone, cloud.backend());
    await study.writeProfile(phone, { targetGrade: 2 }, "edit");
    // A new version of the file, opened on the phone.
    await phone.documentStore.putDocument(document("1001", "v2"));
    await markSeen(phone.documentStore, ["1001"], phoneClock);
    for (let round = 0; round < 2; round++) {
      await runSync(phone, cloud.backend());
      await runSync(pad, cloud.backend());
    }
    const seen = (rt: Runtime) => JSON.parse(rt.documentStore.seenRows()[0]?.value ?? "{}").seenSha;
    expect([phone.user.profile.targetGrade, pad.user.profile.targetGrade, pad.user.profile.firstName]).toEqual([
      2,
      2,
      "Alex",
    ]);
    expect([seen(phone), seen(pad)]).toEqual(["v2", "v2"]);
    expect(phone.stamper.next(syncedTx(phone.db)).at).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
    await closeRuntime(phone);
    runtimes.splice(runtimes.indexOf(phone), 1);
    const again = (await raceDevice(11, phoneClock, env)).rt;
    runtimes.push(again);
    expect(again.stamper.next(syncedTx(again.db)).at).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
  });
});

describe("the student's minutes edit over the settings a device whose clock runs a day ahead wrote", () => {
  it("wins on every device and keeps that device's share, which the row's time stands for", async () => {
    const cloud = memoryCloud();
    const pad = await device(23, { now: () => T0 + DAY });
    const phone = await device(11, { now: () => T0 });
    await plan.setPlanSettings(pad, { sharePercent: 70 });
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    const minutes = [30, 30, 30, 30, 30, 0, 0];
    await plan.setPlanSettings(phone, { minutes });
    for (let round = 0; round < 2; round++) {
      await runSync(phone, cloud.backend());
      await runSync(pad, cloud.backend());
    }
    const held = (rt: Runtime) => [rt.user.planSettings?.minutes, rt.user.planSettings?.sharePercent];
    expect([held(phone), held(pad)]).toEqual([
      [minutes, 70],
      [minutes, 70],
    ]);
    expect(await rowsOf(phone, "setting")).toEqual(await rowsOf(pad, "setting"));
  });
});

describe("housekeeping that would lose to the version held", () => {
  const SEMESTER = "WS 2026/27";
  const chapter = (number: string, title: string): ChapterList["chapters"][number] => ({
    key: chapterKey("S100", SEMESTER, number),
    number,
    title,
    pages: 10,
    slides: null,
    url: null,
    lectureDate: null,
    interimTestDate: null,
    inPastExams: null,
    parts: [],
  });
  const central: ChapterList = {
    moduleCode: "S100",
    semester: SEMESTER,
    source: "",
    provisional: false,
    pastExams: null,
    chapters: [chapter("1", "Einführung"), chapter("2", "Märkte"), chapter("3", "Preise")],
  };

  it("leaves it: a tick from before chapter keys carried the semester, moved onto a chapter unticked since, stays unticked, also on screen", async () => {
    const phone = await device(11, { now: () => T0 });
    phone.reference = { ...phone.reference, chapterLists: [central] };
    const three = central.chapters[2]!.key;
    // Ticked long ago under the old key; the student has unticked the chapter since, under its new one.
    const old = "S100:3:0f0f0f0f";
    await putRow(
      syncedTx(phone.db),
      "tick",
      old,
      { key: old, moduleCode: "S100", number: "3", title: "Preise", done: true },
      { at: T0 - DAY, by: "dOld" },
    );
    phone.user = await loadUserState(phone.db);
    await plan.setTick(phone, "S100", three, false);
    await plan.moveOldTicks(phone);
    const ticked = (ticks: readonly { key: string; done: boolean }[]) =>
      ticks.some((tick) => tick.key === three && tick.done);
    expect([
      ticked(phone.user.ticks),
      ticked(await storedTicks(phone.db)),
      phone.user.ticks.some((tick) => tick.key === old),
    ]).toEqual([false, false, false]);
  });

  it("leaves it: a tick carried back from the own list over a later untick on the central one stays unticked, here and on every device", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const phone = await device(11, { now: () => now });
    const pad = await device(23, { now: () => now });
    // An own list made while the module had no central one: its chapters have keys of their own.
    await plan.saveOwnList(phone, {
      moduleCode: "S100",
      semester: SEMESTER,
      text: "1 Einführung\n2 Märkte\n3 Preise",
      source: "",
    });
    phone.reference = { ...phone.reference, chapterLists: [central] };
    const id = { moduleCode: "S100", semester: SEMESTER };
    const own = ownChapterList(phone.user.ownLists[0]!).chapters[2]!.key;
    const three = central.chapters[2]!.key;
    await plan.setTick(phone, "S100", own, true);
    now += MIN;
    // To the central list, which takes the tick; unticked there later.
    await plan.updateOwnList(phone, id, { active: false });
    now += MIN;
    await plan.setTick(phone, "S100", three, false);
    now += MIN;
    // Back to the own list, whose tick stayed, and to the central one again.
    await plan.updateOwnList(phone, id, { active: true });
    now += MIN;
    await plan.updateOwnList(phone, id, { active: false });
    const done = (rt: Runtime) => rt.user.ticks.find((tick) => tick.key === three)?.done;
    expect(done(phone)).toBe(false);
    await runSync(phone, cloud.backend());
    await runSync(pad, cloud.backend());
    expect(done(pad)).toBe(false);
    expect(await rowsOf(pad, "tick")).toEqual(await rowsOf(phone, "tick"));
  });
});
