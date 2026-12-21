import { afterEach, describe, expect, it } from "vitest";
import { currentOptions, replay, type CardId, type Clock } from "@studium-autopilot/core";
import { allEvents, loadOptionVersions } from "../../data/learningRepo";
import { addDeck, addNote, discardEmptyDeck, setLearningOptions } from "../cardActions";
import { cardAction, rateCard } from "../learningLog";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const ROWS = "SELECT kind, key, value, deleted, updated_at, updated_by, origin";

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

const moduleRow = (rt: Runtime, code: string) =>
  rt.db.get<{ value: string; updated_at: number }>(
    "SELECT value, updated_at FROM user_row WHERE kind = 'module' AND key = ?",
    [code],
  );

describe("a first-start answer while the first sync merges the student's profile", () => {
  const answers = [
    ["the Vorname step", { firstName: "A." }],
    ["the finished first start", { studyStart: "WS 2026/27", track: "open", onboarded: true }],
  ] as const;
  it.each(answers)(
    "keeps the profile and the done first start of the other device, on both, after %s",
    async (_, answer) => {
      let now = T0;
      const clock: Clock = { now: () => now };
      const cloud = memoryCloud();
      const phone = await raceDevice(11, clock);
      runtimes.push(phone.rt);
      const real = {
        studyStart: "WS 2025/26",
        track: "economics",
        leaveSemesters: ["SS 2026"],
        firstName: "Alex",
        onboarded: true,
      };
      await study.writeProfile(phone.rt, real, "edit");
      await runSync(phone.rt, cloud.backend());

      now += MIN;
      const ipad = await raceDevice(29, clock);
      runtimes.push(ipad.rt);
      // The student answers the moment the merge's transaction is queued, on the first start the screen still shows.
      let step: Promise<void> | null = null;
      ipad.hooks.onTransaction = () => void (step = study.writeProfile(ipad.rt, answer, "firstStart"));
      await runSync(ipad.rt, cloud.backend());
      await step;
      expect(step).not.toBeNull();
      now += MIN;
      await runSync(ipad.rt, cloud.backend());
      await runSync(phone.rt, cloud.backend());
      const kept = { studyStart: "WS 2025/26", track: "economics", leaveSemesters: ["SS 2026"], firstName: "Alex" };
      expect([phone.rt.user.profile, ipad.rt.user.profile]).toMatchObject([kept, kept]);
      expect([phone.rt.user.onboarded, ipad.rt.user.onboarded]).toEqual([true, true]);
    },
  );

  it("drops a completion queued behind the merge of another device's finished first start, though its own began first", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    runtimes.push(phone.rt);
    const ipad = await raceDevice(29, clock);
    runtimes.push(ipad.rt);
    // The iPad's first start began first, so its answers outrank the phone's; the phone's ran to its end meanwhile.
    await study.writeProfile(ipad.rt, { firstName: "A." }, "firstStart");
    now += MIN;
    await study.writeProfile(phone.rt, { studyStart: "WS 2025/26", track: "economics", onboarded: true }, "firstStart");
    await runSync(phone.rt, cloud.backend());

    now += MIN;
    // The iPad's completion, admitted while its screen still showed the first start, reaches the write behind the merge. That
    // first start is over: as when the merge had shown first, the phone's start and Variante stay, and the PO checked with them.
    let step: Promise<void> | null = null;
    ipad.hooks.onTransaction = () =>
      void (step = study.writeProfile(
        ipad.rt,
        { studyStart: "WS 2026/27", track: "open", onboarded: true },
        "firstStart",
      ));
    await runSync(ipad.rt, cloud.backend());
    await step;
    expect(step).not.toBeNull();
    now += MIN;
    await runSync(ipad.rt, cloud.backend());
    await runSync(phone.rt, cloud.backend());
    const kept = { studyStart: "WS 2025/26", track: "economics", firstName: "A." };
    expect([phone.rt.user.profile, ipad.rt.user.profile]).toMatchObject([kept, kept]);
    expect([phone.rt.user.onboarded, ipad.rt.user.onboarded]).toEqual([true, true]);
  });
});

describe("an options change while a sync merges another device's", () => {
  it("keeps both: the merged change and this one after it", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    const ipad = await raceDevice(29, clock);
    runtimes.push(phone.rt, ipad.rt);
    await setLearningOptions(ipad.rt, { desiredRetention: 0.85 });
    await runSync(ipad.rt, cloud.backend());
    // The student changes the day start on the phone the moment its sync's merge begins.
    now = T0 + MIN;
    let change: Promise<void> | null = null;
    phone.hooks.onTransaction = () => void (change = setLearningOptions(phone.rt, { dayStartHour: 5 }));
    await runSync(phone.rt, cloud.backend());
    await change;
    const options = currentOptions(phone.rt.learning.options);
    const stored = currentOptions(await loadOptionVersions(phone.rt.db));
    expect([options.desiredRetention, options.dayStartHour, stored.desiredRetention, stored.dayStartHour]).toEqual([
      0.85, 5, 0.85, 5,
    ]);
  });
});

describe("an empty deck left while a sync merges a card into it", () => {
  it("stays, with the card", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    const ipad = await raceDevice(29, clock);
    runtimes.push(phone.rt, ipad.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    now += MIN;
    await addNote(ipad.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(ipad.rt, cloud.backend());
    // The student leaves the empty deck on the phone the moment the phone's sync merges the iPad's card.
    let left: Promise<void> | null = null;
    phone.hooks.onTransaction = () => void (left = discardEmptyDeck(phone.rt, deck));
    await runSync(phone.rt, cloud.backend());
    await left;
    expect(left).not.toBeNull();
    expect([phone.rt.learning.decks.map((d) => d.id), phone.rt.learning.notes.map((n) => n.deckId)]).toEqual([
      [deck],
      [deck],
    ]);
  });
});

describe("an edit while a sync merges", () => {
  it("keeps a local edit later than the other device's, made the moment the sync reads this device's rows", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    const ipad = await raceDevice(29, clock);
    runtimes.push(phone.rt, ipad.rt);
    await study.setModuleState(phone.rt, "B110", { status: "passed", grade: 1.7 });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());

    now = T0 + MIN;
    await study.setModuleState(ipad.rt, "B110", { grade: 2.0 });
    await runSync(ipad.rt, cloud.backend());

    // On the phone the student changes the grade again, later than the iPad did, just as the phone's sync reads its rows.
    now = T0 + 2 * MIN;
    let edit: Promise<void> | null = null;
    phone.hooks.onQuery = {
      sql: ROWS,
      run: () => void (edit = study.setModuleState(phone.rt, "B110", { grade: 1.0 })),
    };
    await runSync(phone.rt, cloud.backend());
    expect(edit).not.toBeNull();
    await edit;

    const row = await moduleRow(phone.rt, "B110");
    expect({ grade: JSON.parse(row?.value ?? "{}").grade, t: row?.updated_at }).toEqual({
      grade: 1.0,
      t: T0 + 2 * MIN,
    });
    expect(phone.rt.user.modules.find((m) => m.code === "B110")?.grade).toBe(1.0);
    // The next sync takes the phone's grade to the iPad.
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    expect(ipad.rt.user.modules.find((m) => m.code === "B110")?.grade).toBe(1.0);
  });

  it("keeps the merged fields of the row an edit changes, when the edit was made while the merge ran", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const ipad = await raceDevice(11, clock);
    const phone = await raceDevice(29, clock);
    runtimes.push(ipad.rt, phone.rt);
    await study.setModuleState(phone.rt, "WIWI-B-1", { status: "open" });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    now += MIN;
    await study.setModuleState(ipad.rt, "WIWI-B-1", { grade: 1.7 });
    await runSync(ipad.rt, cloud.backend());
    now += MIN;
    // The student marks the module passed on the phone the moment its sync merges the iPad's grade.
    let edit: Promise<void> = Promise.resolve();
    phone.hooks.onTransaction = () => {
      edit = study.setModuleState(phone.rt, "WIWI-B-1", { status: "passed" });
    };
    await runSync(phone.rt, cloud.backend());
    await edit;
    for (let i = 0; i < 2; i++) {
      now += MIN;
      await runSync(phone.rt, cloud.backend());
      await runSync(ipad.rt, cloud.backend());
    }
    const [onPhone, onIpad] = [await moduleRow(phone.rt, "WIWI-B-1"), await moduleRow(ipad.rt, "WIWI-B-1")];
    expect(JSON.parse(onPhone?.value ?? "{}")).toMatchObject({ status: "passed", grade: 1.7 });
    expect(onIpad?.value).toBe(onPhone?.value);
    expect(phone.rt.user.modules.find((m) => m.code === "WIWI-B-1")).toMatchObject({ status: "passed", grade: 1.7 });
  });

  it("stamps an edit made while the merge ran after what the merge took in, on a clock a few minutes behind the other", async () => {
    let now = T0;
    const ahead: Clock = { now: () => now + 5 * MIN };
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const ipad = await raceDevice(11, ahead);
    const phone = await raceDevice(29, clock);
    runtimes.push(ipad.rt, phone.rt);
    await study.saveOwnCourse(phone.rt, "course-1", { title: "Excel", ects: 3, passed: false });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    now += MIN;
    // The iPad, its clock five minutes ahead, renames the course.
    await study.saveOwnCourse(ipad.rt, "course-1", { title: "Excel I", ects: 3, passed: false });
    await runSync(ipad.rt, cloud.backend());
    now += MIN;
    // A minute later the student marks it passed on the phone, the moment the phone's sync merges the rename.
    let edit: Promise<unknown> = Promise.resolve();
    phone.hooks.onTransaction = () => {
      edit = study.saveOwnCourse(phone.rt, "course-1", { title: "Excel II", ects: 3, passed: true });
    };
    await runSync(phone.rt, cloud.backend());
    await edit;
    for (let i = 0; i < 3; i++) {
      now += MIN;
      await runSync(phone.rt, cloud.backend());
      await runSync(ipad.rt, cloud.backend());
    }
    const course = (rt: Runtime) =>
      rt.db.get<{ value: string }>("SELECT value FROM user_row WHERE kind = 'keySkillCourse' AND key = 'course-1'");
    const [onPhone, onIpad] = [await course(phone.rt), await course(ipad.rt)];
    expect(JSON.parse(onPhone?.value ?? "{}")).toMatchObject({ title: "Excel II", passed: true });
    expect(onIpad?.value).toBe(onPhone?.value);
  });
});

/** The card's cached state on disk and in memory, and what a replay of the whole log gives. */
async function states(rt: Runtime, card: CardId) {
  const full = replay(await allEvents(rt.db), new Set([card]), await loadOptionVersions(rt.db));
  const cached = await rt.db.get<{ reps: number; suspended: number; buried_day: string | null }>(
    "SELECT reps, suspended, buried_day FROM card_state WHERE card_id = ?",
    [card],
  );
  const expected = full.states.get(card);
  return { cached, memory: rt.learning.states.get(card), expected };
}

describe("a card's event while a sync replays the same card", () => {
  async function setUp() {
    let now = T0;
    const clock: Clock & { set(t: number): void } = { now: () => now, set: (t) => void (now = t) };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    const ipad = await raceDevice(29, clock);
    runtimes.push(phone.rt, ipad.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    const card = phone.rt.learning.notes[0]?.id ?? "";
    // The iPad rates the card; the phone's next sync replays it.
    clock.set(T0 + MIN);
    await rateCard(ipad.rt, card, 3, 4000);
    await runSync(ipad.rt, cloud.backend());
    clock.set(T0 + 2 * MIN);
    return { phone, cloud, card };
  }

  it("leaves the cached state of a rating made then equal to a replay of the whole log", async () => {
    const { phone, cloud, card } = await setUp();
    let rating: Promise<unknown> | null = null;
    phone.hooks.onTransaction = () => void (rating = rateCard(phone.rt, card, 1, 4000));
    await runSync(phone.rt, cloud.backend());
    await rating;
    const { cached, memory, expected } = await states(phone.rt, card);
    expect((await allEvents(phone.rt.db)).filter((event) => event.kind === "rate")).toHaveLength(2);
    expect(cached?.reps).toBe(expected?.reps);
    expect(expected?.reps).toBe(2);
    expect(memory).toEqual(expected);
  });

  it("leaves the cached state of a card buried then equal to a replay of the whole log", async () => {
    const { phone, cloud, card } = await setUp();
    let burying: Promise<unknown> | null = null;
    phone.hooks.onTransaction = () => void (burying = cardAction(phone.rt, card, "bury"));
    await runSync(phone.rt, cloud.backend());
    await burying;
    const { cached, memory, expected } = await states(phone.rt, card);
    expect({ reps: cached?.reps, buried: cached?.buried_day }).toEqual({
      reps: expected?.reps,
      buried: expected?.buriedDay,
    });
    expect(expected?.reps).toBe(1);
    expect(memory).toEqual(expected);
  });
});
