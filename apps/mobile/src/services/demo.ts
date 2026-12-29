/**
 * Demo mode: user name `demo` in the Uni-Login sheet, allowed only while the app holds no real data. It loads the
 * central snapshot and the invented student (`demoUserData`) into the same tables as real data, marks the first start done,
 * and signs in to the fake university through the real login flow. Leaving it deletes everything and returns to the first start.
 */
import {
  addDays,
  berlinToday,
  matchTicks,
  newNoteId,
  parseCardText,
  type ChapterList,
  type TickRecord,
} from "@studium-autopilot/core";
import { DEMO_USERNAME, demoBoards, demoUserData } from "@studium-autopilot/demo";
import { markSeen, verifyCredentials, type FeedId, type SyncReport } from "@studium-autopilot/uni";
import { saveDeviceValue } from "../data/deviceRepo";
import { insertEvent, putDeck, putNote } from "../data/learningRepo";
import { loadReference } from "../data/referenceRepo";
import {
  byStudent,
  deleteFollowedGroup,
  putEventState,
  putGroupChoice,
  putModuleState,
  putOwnCourse,
  putOwnEvent,
  putOwnList,
  putTick,
  putTodo,
  type TickWrite,
} from "../data/userRepo";
import { addBoard } from "../data/boardRepo";
import { saveProfile } from "../data/profileRow";
import { applyCentral, centralStatus } from "./central";
import { demoCentralSourceOf } from "./demoCentral";
import { replayAll } from "./learningLog";
import { disconnectAll } from "./connector/link";
import { writeDemoOwnFiles } from "./demoOwnFiles";
import { clearAttachments, closeMailbox } from "./mail";
import { forgetMensaLoads } from "./mensa";
import { reloadAll, wipeAll } from "./reset";
import { writeRows } from "./rowWrite";
import { accessOf, loginStoreOf, resetTransport, setDevice, setDevices, type Runtime } from "./runtime";

/**
 * Demo is allowed again while in demo mode, and on an app without a real login, without the student's own data and without
 * anything set up that leaving the demo would end (an assistant's link, the student's server): the first-start answers alone,
 * the interests with them, don't count (App Review may tap one, or "Später" first). Entering replaces them with the demo student.
 * The relay's space is no reason: it stays through the demo (`resetDeviceValues`), which sends nothing through it.
 */
export function mayEnterDemo(rt: Runtime): boolean {
  if (rt.device.demo) return true;
  const { user } = rt;
  const ownData =
    user.modules.length > 0 ||
    user.courses.length > 0 ||
    user.eventStates.length > 0 ||
    user.ownEvents.length > 0 ||
    user.hiddenSeries.size > 0 ||
    user.todos.length > 0 ||
    user.boards.length > 0 ||
    user.ticks.length > 0 ||
    user.ownLists.length > 0 ||
    user.planSettings !== null ||
    user.planDay !== null ||
    user.hiddenTopics.size > 0 ||
    user.groupChoices.size > 0 ||
    rt.learning.decks.length > 0 ||
    rt.learning.notes.length > 0;
  const setUp = rt.connector.linked || rt.device.mirror.consentedAt !== null;
  return !rt.uni.login.stored && !ownData && !setUp;
}

/** The demo student's ticks come by number and title, like the plugin's; `matchTicks` finds their chapters in the current lists. */
function keyedTicks(ticks: readonly TickRecord[], lists: readonly ChapterList[]): TickWrite[] {
  return lists.flatMap((list) =>
    matchTicks(ticks, list).matched.map((m) => ({ key: m.key, moduleCode: m.tick.moduleCode, done: true })),
  );
}

async function loadDemoStudent(rt: Runtime, lists: readonly ChapterList[]): Promise<void> {
  const data = demoUserData(rt.deps.clock, rt.deps.demoVariant);
  const taken = new Set<string>();
  const { random } = rt.deps;
  await writeRows(rt, async (tx, at) => {
    await saveProfile(tx, data.profile, true, at);
    // The interests tapped in the first start go with its other answers.
    for (const group of rt.user.follows.keys()) await deleteFollowedGroup(tx, group, at);
    for (const state of data.moduleStates) await putModuleState(tx, state, at);
    for (const course of data.courses) await putOwnCourse(tx, course, at);
    for (const todo of data.todos) await putTodo(tx, todo, at);
    for (const page of demoBoards(rt.deps.clock, rt.deps.demoScenarios?.boards ?? [])) await addBoard(tx, page, at);
    for (const event of data.events) await putOwnEvent(tx, event, at);
    for (const state of data.eventStates) await putEventState(tx, { ...state, updatedAt: at.at }, at);
    for (const choice of data.groupChoices) await putGroupChoice(tx, choice.course, choice.seriesId, at);
    for (const list of data.ownLists) await putOwnList(tx, list, at);
    for (const tick of keyedTicks(data.ticks, lists)) await putTick(tx, tick, at, byStudent(at));
    for (const [position, { deck, text }] of data.decks.entries()) {
      await putDeck(tx, deck, position, at);
      for (const [index, note] of parseCardText(text).notes.entries()) {
        const id = note.id ?? newNoteId(random, (candidate) => taken.has(candidate));
        taken.add(id);
        await putNote(
          tx,
          {
            id,
            deckId: deck.id,
            kind: note.kind,
            front: note.front,
            back: note.back,
            chapter: note.chapter,
            position: index,
            sourceKey: null,
          },
          at,
        );
      }
    }
    for (const event of data.learningEvents) await insertEvent(tx, event);
    await replayAll(tx);
    // In the same transaction: a kill keeps the demo student and the end of the setup together, or neither.
    await saveDeviceValue(tx, "demoSettingUp", false);
  });
}

export async function enterDemo(rt: Runtime, chapterLists: (rt: Runtime) => readonly ChapterList[]): Promise<void> {
  const { clock } = rt.deps;
  // Again while `demoSettingUp`: an app killed before the demo student was stored is in demo mode without one, and the next
  // sign-in sets it up instead of finding the first start. Every step here may run twice.
  if (!rt.device.demo || rt.device.demoSettingUp) {
    forgetMensaLoads(rt);
    await setDevices(rt, {
      demo: true,
      demoSettingUp: true,
      demoPublished: false,
      demoTimetableCompared: false,
      // The demo's invented canteens replace the plans fetched before; the chosen canteen stays.
      mensa: { ...rt.device.mensa, plans: {}, openings: {} },
    });
    resetTransport(rt);
    // The central snapshot first: the student's ticks are matched against its chapter lists.
    const result = await demoCentralSourceOf(rt.deps.demoVariant, clock)(rt.reference.checksums);
    const applied = await applyCentral(rt.db, result, clock.now());
    await setDevice(rt, "central", centralStatus(result, applied, rt.device.central, clock.now()));
    rt.reference = await loadReference(rt.db);
    await loadDemoStudent(rt, chapterLists(rt));
    await reloadAll(rt);
  }
  await rt.credentials.save(DEMO_USERNAME, "demo");
  rt.uni.login = { userName: DEMO_USERNAME, stored: true, checking: false };
  const access = accessOf(rt, "user");
  if (!access) return;
  // The real login flow against the fake university, so the policy and the login state behave as with a real account.
  await verifyCredentials({ login: access.iliasLogin, session: access.iliasSession, store: loginStoreOf(rt), clock });
  for (const feed of ["ilias-calendar", "alma-timetable"] as FeedId[]) {
    const link = await access.discoverFeed(feed);
    if (link.kind === "ok") await rt.credentials.setFeedUrl(feed, link.value);
  }
}

/**
 * After the demo's first complete document sync, which showed the first version of the demo slides: the older files count as
 * opened, the fake ILIAS publishes the second version and `sync` runs again, so "neue Fassung · S. 2–3" is there from the
 * start, and the real-size demo's own files are in their folders (`writeDemoOwnFiles`). Returns that second report; null outside this one moment. `demoPublished` is stored last: an app killed
 * before it publishes again at the next refresh, one killed after it compares the Alma timetable then (`comparesAlma`).
 */
export async function publishDemoVersion(
  rt: Runtime,
  first: SyncReport,
  sync: () => Promise<SyncReport>,
): Promise<SyncReport | null> {
  const demo = rt.uni.demoTransport;
  if (!rt.device.demo || rt.device.demoPublished || !demo || first.stop !== null) return null;
  // The demo student has opened everything older than two days: only recent files are "neu", and the B180 slides can show
  // "neue Fassung" (a new version is compared with the acknowledged one).
  const twoDaysAgo = addDays(berlinToday(rt.deps.clock), -2);
  const old = (await rt.docs.store.documents()).filter(
    (d) => d.file === "local" && d.modifiedDate !== null && d.modifiedDate < twoDaysAgo,
  );
  await markSeen(
    rt.docs.store,
    old.map((d) => d.id),
    rt.deps.clock,
  );
  demo.publishNewVersions();
  // Every container is due again, or the adaptive revisit (1 h after a listing) would leave the new version unseen for an hour.
  const now = rt.deps.clock.now();
  for (const container of await rt.docs.store.containers()) {
    if (container.nextVisitAt > now) await rt.docs.store.putContainer({ ...container, nextVisitAt: now });
  }
  await writeDemoOwnFiles(rt);
  await setDevice(rt, "demoPublished", true);
  return sync();
}

export async function leaveDemo(rt: Runtime): Promise<void> {
  // The demo's mailbox and the attachments it opened are invented too.
  await closeMailbox(rt);
  await clearAttachments(rt).catch(() => undefined);
  // The demo's link holds invented data: it goes with the demo (later, if the server can't be reached now).
  await disconnectAll(rt);
  await wipeAll(rt);
}
