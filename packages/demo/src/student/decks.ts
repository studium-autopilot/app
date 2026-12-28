/**
 * Two flashcard decks in the plain-text card form (`Q :: A`, `Q ::: A` with the reverse card, `?` over several lines, cloze
 * `{{c1::…}}`, formulas as LaTeX between dollars), on first-semester topics of S100 and B180: 22 notes, 26 cards. The app imports
 * them with `parseCardText`; the note ids are fixed, so the invented learning history of the S100 deck lands on the same cards on
 * every install.
 */
import {
  applyCardEvent,
  cardsOfNote,
  createClock,
  learningDay,
  parseCardText,
  reviewDay,
  stampEvent,
  type CardState,
  type Deck,
  type LearningEvent,
  type Rating,
} from "@studium-autopilot/core";

export interface DemoDeck {
  deck: Deck;
  text: string;
}

const S100 = `# Lineare Algebra

Wann ist eine quadratische Matrix invertierbar? :: Genau dann, wenn ihre Determinante ungleich null ist. ^kds1001
Rang einer Matrix :: Die größte Zahl linear unabhängiger Zeilen (gleich der Zahl linear unabhängiger Spalten). ^kds1002
Determinante der Matrix $\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$ :: $ad - bc$ ^kds1003

Ein lineares Gleichungssystem $Ax = b$ mit quadratischem $A$ ist genau dann eindeutig lösbar, wenn {{c1::$\\det(A) \\neq 0$}} gilt. ^kds1004

# Univariate Funktionen

Streng konkave Funktion ::: $f''(x) < 0$ auf dem ganzen Definitionsbereich ^kds1005
Ableitung von $\\ln(x)$ :: $\\frac{1}{x}$ ^kds1006
Elastizität von $f$ an der Stelle $x$ :: $\\varepsilon_f(x) = f'(x) \\cdot \\frac{x}{f(x)}$ ^kds1007

Kettenregel
?
$\\bigl(f(g(x))\\bigr)' = f'(g(x)) \\cdot g'(x)$ ^kds1008

# Optimierung

Notwendige Bedingung für ein inneres lokales Extremum :: $f'(x^*) = 0$ ^kds1009
Hinreichende Bedingung für ein lokales Maximum :: $f'(x^*) = 0$ und $f''(x^*) < 0$ ^kds1010

Im Optimum der Lagrange-Methode ist der Gradient der Zielfunktion ein {{c1::Vielfaches}} des Gradienten der {{c2::Nebenbedingung}}. ^kds1011

Was misst der Lagrange-Multiplikator? :: Um wie viel der optimale Zielwert steigt, wenn die Nebenbedingung um eine Einheit gelockert wird (Schattenpreis). ^kds1012
`;

const B180 = `# Finanzbuchhaltung

Welches Konto steht im Buchungssatz zuerst? :: Das Konto im Soll („Soll an Haben“). ^kdb1001
Wo stehen Zugänge auf einem Aktivkonto? :: Im Soll. ^kdb1002
Wo stehen Zugänge auf einem Passivkonto? :: Im Haben. ^kdb1003
Buchungssatz: Kauf von Waren auf Ziel :: Waren an Verbindlichkeiten aus Lieferungen und Leistungen ^kdb1004

Bilanzgleichung ::: Aktiva = Passiva, also Vermögen = Eigenkapital + Fremdkapital ^kdb1005

# Der Jahresabschluss

Bestandteile des Jahresabschlusses einer Kapitalgesellschaft :: Bilanz, Gewinn- und Verlustrechnung und Anhang (§§ 242, 264 HGB) ^kdb1006

Die Bilanz zeigt die {{c1::Vermögenslage}}, die Gewinn- und Verlustrechnung die {{c2::Ertragslage}}. ^kdb1007

Imparitätsprinzip :: Unrealisierte Verluste müssen ausgewiesen werden, unrealisierte Gewinne dürfen es nicht. ^kdb1008
Abschreibung :: Verteilt die Anschaffungskosten abnutzbarer Anlagegüter als Aufwand über die Nutzungsdauer. ^kdb1009

# Jahresabschlussanalyse

Eigenkapitalquote :: Eigenkapital / Gesamtkapital ^kdb1010
`;

const DAY = 86_400_000;
const MINUTE = 60_000;
const HISTORY_DAYS = 28;

/**
 * Ratings on the S100 deck from `HISTORY_DAYS` to two days before `now`, made with the app's own scheduler: one new card every
 * other day, rated Good twice ten minutes apart, and every review on the day Lernen brings it, every fifth one forgotten. The
 * last two days were skipped, so the demo opens with due cards, new cards left, learnt cards for Abfragen, a recall rate and a
 * forecast. The device is `demo`; the same `now` gives the same events.
 */
export function demoLearningEvents(now: number): LearningEvent[] {
  const cards = parseCardText(S100).notes.flatMap((note) =>
    cardsOfNote({ id: note.id ?? "", kind: note.kind, front: note.front }).map((c) => c.id),
  );
  let clock = createClock("demo");
  const states = new Map<string, CardState>();
  const events: LearningEvent[] = [];
  let reviews = 0;
  // One device that never syncs: a fixed tag keeps the ids apart by `seq` and the same for the same `now`.
  const tag = () => 0;
  const rate = (cardId: string, rating: Rating, t: number) => {
    const stamped = stampEvent(clock, t, { kind: "rate", cardId, rating, durationMs: 7000 }, tag);
    clock = stamped.clock;
    events.push(stamped.event);
    states.set(cardId, applyCardEvent(states.get(cardId), stamped.event).state);
  };
  for (let day = HISTORY_DAYS; day >= 2; day--) {
    let t = now - day * DAY;
    for (const [cardId, state] of states) {
      const due = reviewDay(state);
      if (due !== null && due <= learningDay(t, 4)) rate(cardId, ++reviews % 5 === 0 ? 1 : 3, (t += MINUTE));
      else if (state.phase === "relearning") rate(cardId, 3, (t += MINUTE));
    }
    const fresh = day % 2 ? [] : cards.filter((id) => !states.has(id)).slice(0, 1);
    for (const cardId of fresh) rate(cardId, 3, (t += MINUTE));
    t += 10 * MINUTE;
    for (const cardId of fresh) rate(cardId, 3, (t += MINUTE));
  }
  return events;
}

export function demoDecks(): DemoDeck[] {
  return [
    {
      deck: { id: "demo-deck-s100", moduleCode: "S100", title: "Mathematische Methoden – Grundlagen", paused: false },
      text: S100,
    },
    {
      deck: { id: "demo-deck-b180", moduleCode: "B180", title: "Jahresabschluss – Buchführung", paused: false },
      text: B180,
    },
  ];
}
