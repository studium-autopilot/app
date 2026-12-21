/**
 * The edge case's demo student (docs/demo.md › Edge case): the normal one plus an own chapter list for E210, made before the
 * central data brought one (active, not kept: Lernplan asks once whether to switch), and a leech in the B180 deck: one card
 * forgotten eight times, the default threshold, rated on a device of its own so the S100 deck's history stays as it is.
 */
import {
  applyCardEvent,
  cardsOfNote,
  createClock,
  parseCardText,
  semesterOfDate,
  stampEvent,
  type CardState,
  type IsoDate,
  type LearningEvent,
  type OwnList,
  type Rating,
} from "@studium-autopilot/core";
import type { DemoUserData } from "../student/userData";

const DAY = 86_400_000;
const MINUTE = 60_000;
/** "Imparitätsprinzip" in the B180 deck. */
export const LEECH_NOTE = "kdb1008";
export const LEECH_LAPSES = 8;

/** E210's own list, typed by the student before the central list came: two chapters, no pages, their own times. */
export function edgeOwnList(today: IsoDate): OwnList {
  return {
    moduleCode: "E210",
    semester: semesterOfDate(today),
    chapters: [
      { id: "k1a", number: null, title: "Unsicherheit und Erwartungsnutzen", pages: null, minutes: 90, parts: [] },
      { id: "k2b", number: null, title: "Spieltheorie", pages: null, minutes: 120, parts: [] },
    ],
    source: "",
    since: null,
    active: true,
    kept: false,
  };
}

/**
 * The leech's ratings, made with the app's scheduler from sixty days before `now`: learned with Good, then each time it came due
 * forgotten (Again) and relearned with Good, `LEECH_LAPSES` times. The same `now` gives the same events.
 */
export function leechEvents(deckText: string, now: number): LearningEvent[] {
  const note = parseCardText(deckText).notes.find((one) => one.id === LEECH_NOTE);
  const cardId = note ? cardsOfNote({ id: LEECH_NOTE, kind: note.kind, front: note.front })[0]?.id : undefined;
  if (!note || !cardId) return [];
  let clock = createClock("demo-edge");
  let state: CardState | undefined;
  const events: LearningEvent[] = [];
  let t = now - 60 * DAY;
  const rate = (rating: Rating) => {
    const stamped = stampEvent(clock, t, { kind: "rate", cardId, rating, durationMs: 9000 }, () => 0);
    clock = stamped.clock;
    events.push(stamped.event);
    state = applyCardEvent(state, stamped.event).state;
  };
  const due = () => (t = Math.max(state?.dueAt ?? t, t + MINUTE));
  const settle = () => {
    while (state?.phase !== "review") {
      due();
      rate(3);
    }
  };
  rate(3);
  settle();
  for (let lapse = 0; lapse < LEECH_LAPSES; lapse++) {
    due();
    rate(1);
    settle();
  }
  return events;
}

export function edgeUserData(data: DemoUserData, today: IsoDate, now: number): DemoUserData {
  const b180 = data.decks.find((deck) => deck.deck.moduleCode === "B180");
  return {
    ...data,
    ownLists: [...data.ownLists, edgeOwnList(today)],
    learningEvents: [...data.learningEvents, ...(b180 ? leechEvents(b180.text, now) : [])],
  };
}
