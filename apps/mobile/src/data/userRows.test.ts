import { describe, expect, it } from "vitest";
import { allNoteIds, loadLearning } from "./learningRepo";
import { migrate, MIGRATIONS } from "./migrations";
import { lastStamp } from "./stamp";
import { openNodeDb } from "./testing/nodeDb";
import { syncedTx } from "./testing/syncedTx";
import { deleteTodo, loadUserState, putTick, putTodo, putUserSetting, storedPlanSettings, storedTicks, weighed } from "./userRepo";

const OWN_EVENT = (id: string) =>
  JSON.stringify({ id, source: "own", title: "Lerngruppe", category: "event", start: "2026-11-10", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false });

describe("user rows", () => {
  it("moves the rows of the typed V1 tables into user_row with the same values", async () => {
    const db = openNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 1));
    await db.exec(`
      INSERT INTO device_value VALUES ('deviceId', '"dphone"');
      INSERT INTO profile VALUES (1, 'WS 2025/26', 'economics', '["SS 2026"]', 2.0, 1, 10);
      INSERT INTO module_state VALUES ('B110', '{"code":"B110","status":"passed","grade":2.3}', 11);
      INSERT INTO key_skill_course VALUES ('sq1', 3, 1, 12);
      INSERT INTO event_state VALUES ('central:x', 1, 0, 'Blatt 3 mitbringen', 13), ('central:y', 0, 1, NULL, 14);
      INSERT INTO own_event VALUES ('own:a', '${OWN_EVENT("own:a")}', 0, 15), ('own:b', '${OWN_EVENT("own:b")}', 1, 16);
      INSERT INTO hidden_series VALUES ('central:s', 1, 17), ('central:t', 0, 18);
      INSERT INTO todo VALUES ('t2', 'Zweites', NULL, NULL, 0, 1, 0, 19), ('t1', 'Erstes', 'B110', '2026-11-20', 1, 0, 0, 20),
        ('t3', 'Gelöscht', NULL, NULL, 0, 2, 1, 21);
      INSERT INTO tick VALUES ('S100:1', 'S100', '1', 'Lineare Algebra', NULL, NULL, 1, 22),
        ('B180:II/1', 'B180', '1', 'Buchführung', 'II', 'Finanzbuchhaltung', 0, 23);
      INSERT INTO user_setting VALUES ('dailyMinutes', '90', 24);
      INSERT INTO deck VALUES ('d2', NULL, 'Zweiter', 1, 1, 0, 25), ('d1', 'S100', 'Erster', 0, 0, 0, 26);
      INSERT INTO note VALUES ('n1', 'd1', 'basic', 'Frage', 'Antwort', NULL, 0, NULL, 0, 27),
        ('n2', 'd1', 'cloze', 'x {{c1::y}}', '', 'Kapitel 1', 1, 'src', 1, 28);
    `);
    await migrate(db);

    const user = await loadUserState(db);
    expect(user.profile).toEqual({ studyStart: "WS 2025/26", track: "economics", leaveSemesters: ["SS 2026"], targetGrade: 2 });
    expect(user.onboarded).toBe(true);
    expect(user.modules).toEqual([{ code: "B110", status: "passed", grade: 2.3 }]);
    expect(user.courses).toEqual([{ id: "sq1", title: "", ects: 3, passed: true }]);
    expect(user.eventStates).toEqual([
      { eventId: "central:x", done: true, hidden: false, note: "Blatt 3 mitbringen", updatedAt: 13 },
      { eventId: "central:y", done: false, hidden: true, updatedAt: 14 },
    ]);
    expect(user.ownEvents.map((e) => e.id)).toEqual(["own:a"]);
    expect([...user.hiddenSeries]).toEqual(["central:s"]);
    expect(user.todos).toEqual([
      { id: "t1", text: "Erstes", moduleCode: "B110", due: "2026-11-20", done: true },
      { id: "t2", text: "Zweites", done: false },
    ]);
    expect(user.ticks).toEqual([
      {
        key: "B180:II/1",
        moduleCode: "B180",
        done: false,
        // The row's stamp, carried over from the typed table.
        updatedAt: 23,
        origin: "student",
        effectiveAt: 23,
        old: { moduleCode: "B180", number: "1", title: "Buchführung", parent: { number: "II", title: "Finanzbuchhaltung" } },
      },
      { key: "S100:1", moduleCode: "S100", done: true, updatedAt: 22, origin: "student", effectiveAt: 22, old: { moduleCode: "S100", number: "1", title: "Lineare Algebra" } },
    ]);
    expect(user.planSettings?.minutes).toEqual([90, 90, 90, 90, 90, 90, 90]);

    const learning = await loadLearning(db, "dphone");
    expect(learning.decks).toEqual([
      { id: "d1", moduleCode: "S100", title: "Erster", paused: false },
      { id: "d2", moduleCode: null, title: "Zweiter", paused: true },
    ]);
    expect(learning.notes).toEqual([
      { id: "n1", deckId: "d1", kind: "basic", front: "Frage", back: "Antwort", chapter: null, position: 0, sourceKey: null },
    ]);
    expect(await allNoteIds(db)).toEqual(new Map([["n1", "d1"], ["n2", "d1"]]));

    // The typed tables are gone, every row names this device as its writer, and no stamp is lost.
    expect(await db.get("SELECT name FROM sqlite_master WHERE name IN ('todo', 'deck', 'profile')")).toBeNull();
    expect(await db.get("SELECT COUNT(*) AS n FROM user_row WHERE updated_by <> 'dphone'")).toEqual({ n: 0 });
    expect(await lastStamp(db, "dphone", 0)).toBe(28);
  });

  it("stamps a write with its device and keeps a deletion as a tombstone", async () => {
    const db = openNodeDb();
    await migrate(db);
    await putTodo(syncedTx(db), { id: "t1", text: "Folien drucken", done: false }, 0, { at: 100, by: "dpad" });
    expect((await loadUserState(db)).todos.map((t) => t.id)).toEqual(["t1"]);
    await deleteTodo(syncedTx(db), "t1", { at: 101, by: "dphone" });
    expect((await loadUserState(db)).todos).toEqual([]);
    expect(await db.get("SELECT deleted, updated_at, updated_by FROM user_row WHERE kind = 'todo' AND key = 't1'")).toEqual({
      deleted: 1,
      updated_at: 101,
      updated_by: "dphone",
    });
  });

  it("reads rows from before V8 as the student's from their stamp, and keeps who wrote each value and when it counts from", async () => {
    const db = openNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 7));
    await db.exec(`
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('tick', 'S100:1', '{"key":"S100:1","moduleCode":"S100","done":true}', 1, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('setting', 'studyPlan', '{"sharePercent":70}', 2, 'd');
    `);
    await migrate(db);
    const written = async () => (await storedTicks(db)).map((t) => [t.key, t.origin, t.effectiveAt]);
    expect(await written()).toEqual([["S100:1", "student", 1]]);
    expect(await storedPlanSettings(db)).toMatchObject({ written: { origin: "student", at: 2 } });

    // An applied change counts from when it was sent, not from its stamp.
    await putTick(syncedTx(db), { key: "S100:2", moduleCode: "S100", done: true }, { at: 30, by: "d" }, weighed({ origin: "assistant", at: 3 }));
    await putUserSetting(syncedTx(db), "studyPlan", { sharePercent: 60 }, { at: 50, by: "d" }, weighed({ origin: "assistant", at: 5 }));
    // An older bundle after an update rolled back names neither column: the student's, from its stamp.
    await db.exec(`INSERT OR REPLACE INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('tick', 'S100:3', '{"key":"S100:3","moduleCode":"S100","done":true}', 40, 'd')`);
    // A newer app's writer this one doesn't know: never overwritten, as the student's.
    await db.exec(`INSERT OR REPLACE INTO user_row (kind, key, value, updated_at, updated_by, origin, effective_at) VALUES ('tick', 'S100:4', '{"key":"S100:4","moduleCode":"S100","done":true}', 60, 'd', 'sync', 6)`);
    expect(await written()).toEqual([
      ["S100:1", "student", 1],
      ["S100:2", "assistant", 3],
      ["S100:3", "student", 40],
      ["S100:4", "student", 6],
    ]);
    expect(await storedPlanSettings(db)).toMatchObject({ written: { origin: "assistant", at: 5 } });
  });

  it("leaves out a damaged row instead of failing the whole load", async () => {
    const db = openNodeDb();
    await migrate(db);
    await db.exec(`
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'B110', '{"code":"B110","status":"passed"}', 1, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'B130', '{"code":', 2, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'X', '{"status":"open"}', 3, 'd');
    `);
    expect((await loadUserState(db)).modules).toEqual([{ code: "B110", status: "passed" }]);
  });

  it("reads an older row's focusArea as countsIn", async () => {
    const db = openNodeDb();
    await migrate(db);
    await db.exec(`
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'E313', '{"code":"E313","status":"planned","focusArea":"electiveStudies"}', 1, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'E314', '{"code":"E314","status":"planned","countsIn":"economicPolicy"}', 2, 'd');
    `);
    expect((await loadUserState(db)).modules).toEqual([
      { code: "E313", status: "planned", countsIn: "electiveStudies" },
      { code: "E314", status: "planned", countsIn: "economicPolicy" },
    ]);
  });
});
