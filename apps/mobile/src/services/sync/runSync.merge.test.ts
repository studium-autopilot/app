import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bundledCatalog,
  DEFAULT_PROGRAMME,
  encodeStateFile,
  PROGRAMMES,
  STATE_FILE,
  type Clock,
  type SyncRow,
} from "@studium-autopilot/core";
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import { addDeck, addNote } from "../cardActions";
import { refreshDocumentsView } from "../documents";
import { rateCard, undoRating } from "../learningLog";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number, clock: Clock): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

const padTodo = (key: string, text: string): SyncRow => ({
  kind: "todo",
  key,
  value: JSON.stringify({ id: key, text, done: false, position: 1 }),
  t: T0 - MIN,
  device: "dPad",
  deleted: false,
});

describe("after a merge", () => {
  it("an edit is stamped past what was merged, also on a device whose clock is behind", async () => {
    const cloud = memoryCloud();
    const ipad = await device(29, { now: () => T0 + 5 * MIN });
    const phone = await device(11, { now: () => T0 });
    await study.addTodo(ipad, { text: "Bibliothek" });
    await runSync(ipad, cloud.backend());
    await runSync(phone, cloud.backend());
    await study.setTodoDone(phone, phone.user.todos[0]?.id ?? "", true);
    await runSync(phone, cloud.backend());
    await runSync(ipad, cloud.backend());
    expect(ipad.user.todos.map((todo) => [todo.text, todo.done])).toEqual([["Bibliothek", true]]);
  });
});

describe("what a merge leaves", () => {
  const document = (id: string): DocumentRow => ({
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
    sha256: "v1",
    bytes: 1,
    fileModifiedAt: 1,
    fileListing: "",
    downloadedAt: 0,
    oversize: false,
    failures: 0,
    retryAt: 0,
    deletedAt: null,
  });

  it("reads the study with the merged programme's catalog: a fresh install whose first sync brings a Master's profile", async () => {
    const cloud = memoryCloud();
    const master = PROGRAMMES.find((programme) => programme.id !== DEFAULT_PROGRAMME)!.id;
    const pad = await device(29, { now: () => T0 });
    await study.writeProfile(pad, { programme: master, onboarded: true }, "edit");
    await runSync(pad, cloud.backend());
    const phone = await device(11, { now: () => T0 });
    expect(phone.catalog).toBe(bundledCatalog(DEFAULT_PROGRAMME));
    const first = await runSync(phone, cloud.backend());
    expect(phone.catalog).toBe(bundledCatalog(master));
    // The first start is skipped once, when the profile came; a later merge on a device that has it says nothing of it.
    await study.addTodo(pad, { text: "Später" });
    await runSync(pad, cloud.backend());
    const later = await runSync(phone, cloud.backend());
    const onboarded = (outcome: typeof first) => (outcome.kind === "synced" ? outcome.merged.onboarded : null);
    expect([onboarded(first), onboarded(later), phone.user.todos.length]).toEqual([true, false, 1]);
  });

  it("still says what it merged when the documents view fails to build with the merged programme's catalog", async () => {
    const cloud = memoryCloud();
    const id = PROGRAMMES.find(
      (programme) => programme.id === "ma-peace-research-and-international-relations-po2024",
    )!.id;
    const pir = bundledCatalog(id);
    const pad = await device(29, { now: () => T0 });
    await study.writeProfile(pad, { programme: id, onboarded: true }, "edit");
    await runSync(pad, cloud.backend());
    const phone = await device(11, { now: () => T0 });
    await refreshDocumentsView(phone);
    // The groups' read fails once, for the build with the merged programme's catalog.
    const groups = phone.documentStore.groups.bind(phone.documentStore);
    let failed = false;
    vi.spyOn(phone.documentStore, "groups").mockImplementation(() =>
      phone.catalog === pir && !failed ? ((failed = true), Promise.reject(new Error("disk I/O error"))) : groups(),
    );
    const outcome = await runSync(phone, cloud.backend());
    expect([failed, outcome.kind === "synced" && outcome.merged.data, phone.catalog === pir]).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("keeps acknowledgments out of the rows and shows them in the documents at once; another device's events stay its own", async () => {
    const cloud = memoryCloud();
    const pad = await device(29, { now: () => T0 });
    const phone = await device(11, { now: () => T0 });
    await pad.documentStore.putDocument(document("1001"));
    await markSeen(pad.documentStore, ["1001"], { now: () => T0 });
    const deck = await addDeck(pad, { title: "Makro", moduleCode: null });
    await addNote(pad, deck, { kind: "basic", front: "BIP", back: "?" });
    await rateCard(pad, pad.learning.notes[0]?.id ?? "", 3, 4000);
    await runSync(pad, cloud.backend());
    await phone.documentStore.putDocument(document("1001"));
    // The documents view is built again once the acknowledgment is in: the file no longer shows as new.
    const built = phone.documentsBuild;
    await runSync(phone, cloud.backend());
    expect([
      phone.documentsBuild > built,
      JSON.parse(phone.documentStore.seenRows()[0]?.value ?? "{}").seenSha,
    ]).toEqual([true, "v1"]);
    expect(await phone.db.get("SELECT COUNT(*) AS n FROM user_row WHERE kind = 'documentSeen'")).toEqual({ n: 0 });
    // The iPad's rating came from the iPad's file: this device's own month files don't carry it.
    expect(await phone.db.all("SELECT source FROM learning_event")).toEqual([{ source: pad.device.deviceId }]);
    await runSync(phone, cloud.backend());
    expect([...cloud.files.keys()].filter((path) => path.startsWith(`${phone.device.deviceId}/learning-`))).toEqual([]);
  });
});

describe("another iCloud account", () => {
  it("has its files read and this device's written again, whatever their versions in the first", async () => {
    const [first, second] = [memoryCloud("account-1"), memoryCloud("account-2")];
    const phone = await device(11, { now: () => T0 });
    await study.addTodo(phone, { text: "Heute notiert" });
    first.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo("pad1", "Im ersten Konto")]).text);
    await runSync(phone, first.backend());
    // The second account's iPad file has the version the first one's had: another file all the same.
    second.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo("pad2", "Im zweiten Konto")]).text);
    expect(second.files.get(`dPad/${STATE_FILE}`)?.version).toBe(first.files.get(`dPad/${STATE_FILE}`)?.version);
    await runSync(phone, second.backend());
    expect(phone.user.todos.map((todo) => todo.text).sort()).toEqual([
      "Heute notiert",
      "Im ersten Konto",
      "Im zweiten Konto",
    ]);
    expect(second.files.get(`${phone.device.deviceId}/${STATE_FILE}`)?.text).toContain("Im zweiten Konto");
  });
});

describe("a rating and its undo in different month files", () => {
  it("leave the card as before on a device that reads them at different syncs", async () => {
    // 31 October, 23:50 in Berlin: the rating goes into October's file, the undo 20 minutes later into November's.
    let now = Date.UTC(2026, 9, 31, 22, 50);
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await device(11, clock);
    const ipad = await device(29, clock);
    const deck = await addDeck(phone, { title: "Makro", moduleCode: null });
    await addNote(phone, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(phone, cloud.backend());
    await runSync(ipad, cloud.backend());
    const card = phone.learning.notes[0]?.id ?? "";
    const rated = await rateCard(phone, card, 3, 4000);
    now += 20 * MIN;
    await undoRating(phone, rated.eventId, card);
    await runSync(phone, cloud.backend());
    expect([...cloud.files.keys()].filter((path) => path.includes("/learning-")).sort()).toEqual([
      `${phone.device.deviceId}/learning-2026-10.jsonl`,
      `${phone.device.deviceId}/learning-2026-11.jsonl`,
    ]);

    let novemberHere = false;
    const backend = cloud.backend({ pending: (file) => !novemberHere && file.name === "learning-2026-11.jsonl" });
    await runSync(ipad, backend);
    expect(ipad.learning.states.get(card)).toEqual(rated.after);
    novemberHere = true;
    await runSync(ipad, backend);
    expect(ipad.learning.states.get(card)).toEqual(phone.learning.states.get(card));
    expect(ipad.learning.states.get(card)?.phase).toBe("new");
  });
});
