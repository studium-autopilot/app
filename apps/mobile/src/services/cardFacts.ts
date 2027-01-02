/**
 * What the learning log and the student's study say about each card today, for every reader of the cards (the snapshot, sessions,
 * the widget): the stored states as this student remembers them (`fitMemory`), those due too late moved before the module's exam
 * (`beforeExam`), and the exam of each deck's module. Worked out from data the app has, never stored: the tables keep what the log
 * replays to on every device.
 *
 * A rating replaces one card's state object, so only that card is worked out again; the fit once a learning day, or when the
 * answers before today changed (a sync, an undo). A later day goes by a fit of its own, which today's answers count in, made only
 * when that day is asked for.
 */
import {
  beforeExam,
  cardExam,
  currentOptions,
  fitMemory,
  fittedState,
  fittedWeights,
  learningDay,
  limitKey,
  memoryOf,
  newCardState,
  optionsAt,
  previewRatings,
  toDayNumber,
  type CardExam,
  type CardId,
  type CardState,
  type Deck,
  type HourAt,
  type IsoDate,
  type LearningOptions,
  type MemoryFit,
  type ModuleCode,
  type OptionsVersion,
  type Rating,
  type RatingPreview,
  type ReviewEntry,
  type StudyData,
} from "@studium-autopilot/core";
import type { CardIndex } from "./learningView";
import { memo } from "./memo";

export interface CardFacts {
  states: ReadonlyMap<CardId, CardState>;
  /** Per `limitKey`, for decks with a module. */
  exams: ReadonlyMap<string, CardExam>;
  /** The learning day of each exam ahead, while new cards are to keep up with it (`examPace`). */
  examDays: ReadonlyMap<string, number>;
  /** Of each exam ahead whose date is known, not estimated: what a check looks ahead to, whatever new cards do. */
  checkDays: ReadonlyMap<string, number>;
  /**
   * As they stand on a later learning day with nothing learnt until then: today's answers count in the fit, and an exam before
   * that day moves no card any more.
   */
  on(day: number): Pick<CardFacts, "states" | "examDays">;
  fit: MemoryFit;
  /** The state each rating would give the card now, as `states` would then show it. */
  preview(cardId: CardId, now: number): RatingPreview;
}

export interface CardFactsInput {
  index: CardIndex;
  decks: readonly Deck[];
  states: ReadonlyMap<CardId, CardState>;
  reviews: readonly ReviewEntry[];
  versions: readonly OptionsVersion[];
  study: StudyData;
  /** This semester's modules (`semesterModules`). */
  modules: readonly ModuleCode[];
  today: IsoDate;
  now: number;
}

/** A card's state as shown, and `own` without the exam that may have moved it. */
interface Shown {
  view: CardState;
  own: CardState;
}

function byCard(reviews: readonly ReviewEntry[]): Map<CardId, ReviewEntry[]> {
  const cards = new Map<CardId, ReviewEntry[]>();
  for (const review of reviews) {
    const own = cards.get(review.cardId);
    if (own) own.push(review);
    else cards.set(review.cardId, [review]);
  }
  return cards;
}

export function examsOf(
  decks: readonly Deck[],
  study: StudyData,
  modules: readonly ModuleCode[],
  today: IsoDate,
): Map<string, CardExam> {
  const semester = new Set(modules);
  const exams = new Map<string, CardExam>();
  for (const deck of decks) {
    const key = limitKey(deck);
    if (!deck.moduleCode || exams.has(key)) continue;
    const exam = cardExam(study, deck.moduleCode, today, semester);
    if (exam) exams.set(key, exam);
  }
  return exams;
}

const daysOf = (exams: ReadonlyMap<string, CardExam>, known: boolean): Map<string, number> =>
  new Map(
    [...exams].flatMap(([key, exam]) =>
      exam.over || (known && exam.estimated) ? [] : [[key, toDayNumber(exam.date)]],
    ),
  );
const NO_DAYS: ReadonlyMap<string, number> = new Map();

export function createCardFacts(): (input: CardFactsInput) => CardFacts {
  const exams = memo(examsOf);
  const days = memo(daysOf);
  const knownDays = memo(daysOf);
  const grouped = memo(byCard);
  const hours = memo(
    (versions: readonly OptionsVersion[]): HourAt =>
      (t) =>
        optionsAt(versions, t).dayStartHour,
  );
  /** The two used last: today's, and the one all later days share. */
  let fits: readonly { key: string; index: CardIndex; hourAt: HourAt; fit: MemoryFit }[] = [];

  /** The answers of `day` itself don't count yet, so a rating leaves today's fit as it is. */
  const fitOf = (reviews: readonly ReviewEntry[], index: CardIndex, hourAt: HourAt, day: number): MemoryFit => {
    const before = reviews.filter((r) => r.day < day);
    const key = [before.length, before.reduce((sum, r) => sum + (r.t % 1e9) * r.rating, 0)].join();
    const used = fits.find((f) => f.key === key && f.index === index && f.hourAt === hourAt) ?? {
      key,
      index,
      hourAt,
      fit: fitMemory(byCard(before), (id) => keyOf(index).get(id), day, hourAt),
    };
    fits = [used, ...fits.filter((f) => f !== used)].slice(0, 2);
    return used.fit;
  };
  const keyOf = memo((index: CardIndex) => new Map(index.cards.map((c) => [c.id, c.limitKey])));

  const build = memo(
    (
      index: CardIndex,
      raw: ReadonlyMap<CardId, CardState>,
      reviews: readonly ReviewEntry[],
      options: LearningOptions,
      hourAt: HourAt,
      fit: MemoryFit,
      ahead: ReadonlyMap<string, CardExam>,
      seen: WeakMap<CardState, Shown>,
    ): CardFacts => {
      const examDays = days(ahead, false);
      // An estimated day is good enough to spread new cards, not to move a repeat.
      const checkDays = knownDays(ahead, true);
      const hour = options.dayStartHour;
      /** `state` after `ratings`, as this student remembers it (`by`) and with the exam in view. */
      const shown = (by: MemoryFit, cardId: CardId, state: CardState, ratings: () => readonly ReviewEntry[]): Shown => {
        if (state.phase !== "review") return { view: state, own: state };
        const key = keyOf(index).get(cardId);
        const weights = fittedWeights(by, key ?? null);
        const own =
          weights === options.weights ? state : fittedState(state, memoryOf(ratings(), weights, hourAt), options);
        const examDay = key === undefined ? undefined : checkDays.get(key);
        return { view: examDay === undefined ? own : beforeExam(own, cardId, examDay, hour), own };
      };
      /** Every card by one fit; `moved`: those an exam moved, as they would be without it. */
      const allBy = (by: MemoryFit, made: WeakMap<CardState, Shown>) => {
        const states = new Map<CardId, CardState>();
        const moved = new Map<CardId, CardState>();
        for (const [cardId, state] of raw) {
          let one = made.get(state);
          if (!one) made.set(state, (one = shown(by, cardId, state, () => grouped(reviews).get(cardId) ?? [])));
          states.set(cardId, one.view);
          if (one.view !== one.own) moved.set(cardId, one.own);
        }
        return { by, states, moved };
      };
      const current = allBy(fit, seen);
      let later = current;
      const pacing = options.examPace ? examDays : NO_DAYS;
      return {
        states: current.states,
        exams: ahead,
        examDays: pacing,
        checkDays,
        on(day) {
          const then = fitOf(reviews, index, hourAt, day);
          if (later.by !== then) later = then === fit ? current : allBy(then, new WeakMap());
          const { states, moved } = later;
          const back = [...moved].filter(([id]) => (checkDays.get(keyOf(index).get(id) ?? "") ?? day) < day);
          return { states: back.length ? new Map([...states, ...back]) : states, examDays: pacing };
        },
        fit,
        preview(cardId, now) {
          const before = raw.get(cardId) ?? newCardState();
          const next = previewRatings(before, { cardId, options, now });
          const past = grouped(reviews).get(cardId) ?? [];
          const rated = (rating: Rating) =>
            shown(fit, cardId, next[rating - 1] as CardState, () => [
              ...past,
              {
                eventId: "",
                cardId,
                t: now,
                day: learningDay(now, hour),
                rating,
                phaseBefore: before.phase,
                intervalBefore: before.intervalDays,
                intervalAfter: 0,
                durationMs: 0,
              },
            ]).view;
          return [rated(1), rated(2), rated(3), rated(4)];
        },
      };
    },
  );
  // Views hold as long as what they were made from: the fit, the exams, the cards' modules and the options.
  const views = memo(
    (_fit: MemoryFit, _exams: ReadonlyMap<string, CardExam>, _index: CardIndex, _options: LearningOptions) =>
      new WeakMap<CardState, Shown>(),
  );

  return ({ index, decks, states, reviews, versions, study, modules, today, now }) => {
    const options = currentOptions(versions);
    const hourAt = hours(versions);
    const ahead = exams(decks, study, modules, today);
    const fit = fitOf(reviews, index, hourAt, learningDay(now, options.dayStartHour));
    return build(index, states, reviews, options, hourAt, fit, ahead, views(fit, ahead, index, options));
  };
}
