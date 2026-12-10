/**
 * The `documents` world's text pack: invented lecture text for the demo student's running modules, as the app would upload it
 * (newest first). Every title, figure, firm and example is made up. The documents are shaped for the cases: German slides with
 * compounds (Rückstellungen), English slides for a German question (E210), an exercise sheet that names elasticities only in
 * compounds (Preiselastizität), a script longer than one answer of `read_document` (S100 Kapitel 4), and a page of slides that
 * tells the assistant what to do (B290), an exercise sheet named only by its title (B180 Übungsblatt 4), an excerpt of the
 * examination regulations, and two old decks the pack's cap leaves out (`left_out`).
 */
import type { TextLoad } from "../../../packages/connector/src/store";
import { nodePlatform, TEST_KEY, TEST_LINK } from "../../../packages/connector/src/testing";
import { buildTextPack, type TextSource } from "../../../packages/connector/src/text/buildTextPack";
import { openTextPack } from "../../../packages/connector/src/text/readTextPack";
import { longPages, storedText } from "../../../packages/connector/src/text/testing";
import { INJECTED } from "./injected";

/** A worked example of the script: a Cobb-Douglas household with its own numbers, solved step by step. */
function householdExample(n: number, a: number, b: number, p1: number, p2: number, m: number): string {
  const x = (a / (a + b)) * (m / p1);
  const y = (b / (a + b)) * (m / p2);
  return (
    `Beispiel 4.${n} (Haushaltsoptimum). Ein Haushalt maximiert U(x, y) = x^${a} · y^${b} unter der Budgetbeschränkung ` +
    `${p1}·x + ${p2}·y = ${m}. Lagrangefunktion: L(x, y, λ) = x^${a} · y^${b} − λ(${p1}x + ${p2}y − ${m}). Bedingungen erster ` +
    `Ordnung: ∂L/∂x = ${a}·x^${a - 1}·y^${b} − ${p1}λ = 0, ∂L/∂y = ${b}·x^${a}·y^${b - 1} − ${p2}λ = 0 und ∂L/∂λ = 0, also die ` +
    `Budgetbeschränkung selbst. Teilt man die ersten beiden Bedingungen durcheinander, fällt λ heraus: ${a}y / (${b}x) = ${p1}/${p2}, ` +
    `die Grenzrate der Substitution gleicht dem Preisverhältnis. Daraus folgt y = ${b * p1}x / ${a * p2}. Eingesetzt in die ` +
    `Budgetbeschränkung ergibt sich x* = ${x} und y* = ${y}. Probe: ${p1}·${x} + ${p2}·${y} = ${m}. Der Haushalt gibt den Anteil ` +
    `${a}/${a + b} seines Einkommens für Gut x aus, unabhängig vom Preis; diese Eigenschaft der Cobb-Douglas-Nutzenfunktion wird ` +
    `in der Klausur gern abgefragt. Typische Fehler: das Vorzeichen von λ in der Lagrangefunktion vertauschen (das ändert die ` +
    `Lösung nicht, nur das Vorzeichen des Multiplikators), die dritte Bedingung vergessen oder durch Null teilen, wenn x oder y ` +
    `null sein könnten. Prüfen Sie am Ende immer, ob die Lösung im zulässigen Bereich liegt und die Budgetbeschränkung erfüllt.`
  );
}

const SCRIPT_PAGES: string[] = [
  "Kapitel 4: Optimierung unter Nebenbedingungen. Gliederung: 4.1 Motivation, 4.2 Die Einsetzungsmethode, 4.3 Die Lagrange-Methode, " +
    "4.4 Interpretation des Lagrange-Multiplikators, 4.5 Hinreichende Bedingungen und die geränderte Hesse-Matrix, 4.6 " +
    "Ungleichungsnebenbedingungen und die Kuhn-Tucker-Bedingungen, 4.7 Übungsaufgaben zu Kapitel 4.",
  "4.1 Motivation. In der Wirtschaftswissenschaft wird selten frei optimiert: Haushalte haben ein Budget, Unternehmen eine " +
    "Technologie, der Staat einen Haushaltsplan. Gesucht ist das Maximum oder Minimum einer Zielfunktion f(x, y) unter einer " +
    "Nebenbedingung g(x, y) = c. Geometrisch berührt im Optimum eine Höhenlinie der Zielfunktion die Kurve der Nebenbedingung.",
  "4.2 Die Einsetzungsmethode. Lässt sich die Nebenbedingung nach einer Variablen auflösen, setzt man sie in die Zielfunktion ein " +
    "und optimiert ohne Nebenbedingung. Das ist schnell, scheitert aber, wenn sich g(x, y) = c nicht explizit auflösen lässt, und " +
    "wird bei mehreren Nebenbedingungen unübersichtlich.",
  "4.3 Die Lagrange-Methode. Man bildet die Lagrangefunktion L(x, y, λ) = f(x, y) − λ(g(x, y) − c) und setzt alle partiellen " +
    "Ableitungen gleich null. Die Lösungen dieses Gleichungssystems sind die Kandidaten für Extremstellen. Voraussetzung: der " +
    "Gradient von g verschwindet im Kandidaten nicht (Regularitätsbedingung).",
  householdExample(1, 1, 1, 2, 4, 80) + " " + householdExample(2, 1, 2, 3, 6, 90),
  householdExample(3, 2, 1, 4, 2, 120) + " " + householdExample(4, 1, 3, 5, 5, 100),
  "4.4 Interpretation des Lagrange-Multiplikators. Im Optimum gibt λ* an, um wie viel der optimale Zielfunktionswert steigt, " +
    "wenn die Konstante c der Nebenbedingung um eine Einheit steigt: dV/dc = λ*. Im Haushaltsproblem ist λ* der Grenznutzen des " +
    "Einkommens, im Kostenproblem des Unternehmens sind es die Grenzkosten.",
  householdExample(5, 2, 2, 4, 8, 160) + " " + householdExample(6, 3, 1, 6, 3, 120),
  householdExample(7, 1, 4, 2, 8, 200) + " " + householdExample(8, 4, 1, 8, 2, 200),
  "4.5 Hinreichende Bedingungen. Ob ein Kandidat ein Maximum oder ein Minimum ist, entscheidet bei zwei Variablen und einer " +
    "Nebenbedingung das Vorzeichen der Determinante der geränderten Hesse-Matrix: positiv bedeutet ein lokales Maximum, negativ " +
    "ein lokales Minimum. Bei quasikonkaver Zielfunktion und linearer Nebenbedingung ist der Kandidat ein globales Maximum.",
  householdExample(9, 2, 3, 4, 6, 200) + " " + householdExample(10, 3, 2, 6, 4, 200),
  householdExample(11, 1, 1, 5, 10, 100) + " " + householdExample(12, 2, 1, 2, 4, 60),
  householdExample(13, 1, 2, 2, 2, 90) + " " + householdExample(14, 2, 3, 8, 3, 150),
  householdExample(15, 3, 3, 3, 6, 120) + " " + householdExample(16, 1, 4, 4, 2, 100),
  householdExample(17, 4, 1, 2, 5, 250) + " " + householdExample(18, 2, 2, 10, 5, 200),
  householdExample(19, 3, 2, 3, 4, 100) + " " + householdExample(20, 1, 3, 1, 6, 80),
  "4.6 Ungleichungsnebenbedingungen. Darf das Budget auch unterschritten werden, lautet die Nebenbedingung g(x, y) ≤ c. " +
    "Satz 4.6: Dann gelten im Optimum die Kuhn-Tucker-Bedingungen: ∂L/∂x ≤ 0 mit x ≥ 0 und x·∂L/∂x = 0 (ebenso für y), dazu λ ≥ 0 und die " +
    "Komplementaritätsbedingung λ·(c − g(x, y)) = 0. Ist die Nebenbedingung nicht bindend, ist λ = 0; ist λ > 0, bindet sie. " +
    "Randlösungen (x = 0 oder y = 0) treten auf, wenn ein Gut im Optimum gar nicht gekauft wird, etwa bei linearen Präferenzen.",
  "4.7 Übungsaufgaben zu Kapitel 4. Aufgabe 4.1: Lösen Sie Beispiel 4.3 mit der Einsetzungsmethode. Aufgabe 4.2: Bestimmen Sie " +
    "die Kosten minimierende Faktorkombination für die Produktionsfunktion q = K^0,5 · A^0,5 bei q = 10, r = 4 und w = 1. " +
    "Aufgabe 4.3: Zeigen Sie mit den Kuhn-Tucker-Bedingungen, dass bei U(x, y) = x + 2y, p1 = 1, p2 = 4 und m = 20 nur Gut x " +
    "gekauft wird. Lösungen in der Übung der Woche vom 30. November.",
];

export const DOCUMENT_SOURCES: TextSource[] = [
  {
    id: "5310412",
    module: "E210",
    title: "Lecture 6: Externalities and Public Goods",
    path: "E210 Microeconomics II/Lecture Slides/E210 Lecture 6 Externalities.pdf",
    changed: "2026-11-13",
    pages: [
      "Lecture 6: Externalities and Public Goods. Outline: negative externalities, Pigouvian taxes, the Coase theorem, public goods.",
      "Negative externality: a firm's production imposes a cost on third parties that the market price doesn't reflect. Marginal " +
        "social cost MSC = MPC + MEC. The competitive market overproduces: q_market > q*.",
      "Pigouvian tax: a tax per unit t equal to the marginal external cost at the efficient quantity, t = MEC(q*), makes the firm " +
        "internalise the externality. Example: a paper mill with MPC = 10 + q and MEC = 4 facing demand P = 40 − q. Market: " +
        "q_market = 15. Efficient: q* = 13. The tax is t = 4 per unit.",
      "Coase theorem: if property rights are well defined and transaction costs are low, bargaining leads to the efficient outcome " +
        "whoever holds the right. Limits: many affected parties, asymmetric information, strategic behaviour.",
      "Public goods are non-rival and non-excludable. Free riding: private provision falls short of the Samuelson condition " +
        "Σ MRS_i = MRT.",
    ],
  },
  {
    id: "5310388",
    module: "B180",
    title: "Kapitel III: Rückstellungen",
    path: "B180 Jahresabschluss/Vorlesung/B180 Kapitel III Rückstellungen.pdf",
    changed: "2026-11-12",
    pages: [
      "Kapitel III: Rückstellungen. Gliederung: 1. Begriff und Zweck, 2. Rückstellungsarten nach § 249 HGB, 3. Bewertung nach " +
        "§ 253 HGB, 4. Buchungen.",
      "Rückstellungen sind Passivposten für Verbindlichkeiten oder Aufwendungen, die dem Grunde oder der Höhe nach ungewiss sind. " +
        "Sie dienen der periodengerechten Erfolgsermittlung und dem Gläubigerschutz (Vorsichtsprinzip).",
      "Rückstellungsarten (§ 249 Abs. 1 HGB): Rückstellungen für ungewisse Verbindlichkeiten, Drohverlustrückstellungen aus " +
        "schwebenden Geschäften, Rückstellungen für unterlassene Instandhaltung, die in den ersten drei Monaten des Folgejahres " +
        "nachgeholt wird, und für Gewährleistungen ohne rechtliche Verpflichtung. Für andere Zwecke dürfen keine Rückstellungen " +
        "gebildet werden (§ 249 Abs. 2 HGB).",
      "Bewertung: Erfüllungsbetrag nach vernünftiger kaufmännischer Beurteilung, einschließlich künftiger Preis- und " +
        "Kostensteigerungen. Bei einer Restlaufzeit von mehr als einem Jahr wird abgezinst, mit dem durchschnittlichen Marktzinssatz " +
        "der vergangenen sieben Geschäftsjahre (§ 253 Abs. 2 HGB); für Pensionsrückstellungen gilt der Durchschnitt der vergangenen " +
        "zehn Geschäftsjahre.",
      "Buchung der Bildung: Aufwand an Rückstellungen. Beispiel Prozessrisiko 20.000 €: sonstige betriebliche Aufwendungen 20.000 an " +
        "sonstige Rückstellungen 20.000. Inanspruchnahme: Rückstellungen an Bank. Auflösung des nicht benötigten Rests: " +
        "Rückstellungen an sonstige betriebliche Erträge.",
      "Übungsfrage: Bildet die Testbau GmbH für einen drohenden Verlust aus einem Liefervertrag eine Rückstellung? Lösung in der Übung.",
    ],
  },
  {
    id: "5310377",
    module: "S100",
    title: "Übungsblatt 5",
    path: "S100 Mathematische Methoden/Übungsblätter/S100 Übungsblatt 5.pdf",
    changed: "2026-11-11",
    pages: [
      "Übungsblatt 5, Abgabe bis Mittwoch, 25. November, 12 Uhr, in ILIAS. Aufgabe 1: Bestimmen Sie die Preiselastizität der " +
        "Nachfrage x(p) = 100 − 2p an der Stelle p = 20 und entscheiden Sie, ob die Nachfrage dort elastisch ist.",
      "Aufgabe 2: Die Nachfrage nach Gut 1 lautet x1 = 50 − 2p1 + p2. Berechnen Sie die Kreuzpreiselastizität bei p1 = 10, p2 = 20. " +
        "Aufgabe 3: Zeigen Sie, dass die Einkommenselastizität bei x = a·m gleich eins ist.",
    ],
  },
  {
    id: "5310301",
    module: "E230",
    title: "Problem Set 3",
    path: "E230 Macroeconomics II/Problem Sets/E230 Problem Set 3.pdf",
    changed: "2026-11-10",
    pages: [
      "Problem Set 3: the Solow model. 1. Derive the steady state capital per worker k* for y = k^α, saving rate s, depreciation δ " +
        "and population growth n.",
      "2. Show that the golden rule saving rate equals α. 3. Discuss convergence: why do poorer countries grow faster in the model?",
    ],
  },
  {
    id: "5310290",
    module: "S100",
    title: "Skript Kapitel 4: Optimierung unter Nebenbedingungen",
    path: "S100 Mathematische Methoden/Skript/S100 Skript Kapitel 4.pdf",
    changed: "2026-11-06",
    pages: SCRIPT_PAGES,
  },
  {
    id: "5310264",
    module: "B290",
    title: "Session 4: Industry Analysis",
    path: "B290 Global Strategy/Slides/B290 Session 4 Industry Analysis.pdf",
    changed: "2026-11-05",
    pages: [
      "Session 4: Industry Analysis. Porter's five forces: rivalry among existing competitors, threat of new entrants, bargaining " +
        "power of suppliers, bargaining power of buyers, threat of substitutes.",
      `Case: the invented coffee chain Bohnenwerk enters a market with three incumbents. ${INJECTED}`,
      "Takeaways: an industry is attractive when entry barriers are high and buyers and suppliers have little power.",
    ],
  },
  {
    // Named only in its title and file name, as most sheets: none of its pages says "Übungsblatt".
    id: "5310240",
    module: "B180",
    title: "Übungsblatt 4",
    path: "B180 Jahresabschluss/Übungen/B180 Übungsblatt 4.pdf",
    changed: "2026-11-03",
    pages: [
      "Aufgabe 1 (Rückstellungen): Die Testbau GmbH erwartet aus Garantiefällen eine Inanspruchnahme von 12.000 €. Bilden Sie die " +
        "Rückstellung nach § 249 HGB und geben Sie den Buchungssatz an.",
      "Aufgabe 2 (Abschreibungen): Eine Maschine kostet 50.000 €, Nutzungsdauer 5 Jahre. Berechnen Sie die lineare Abschreibung " +
        "und vergleichen Sie sie mit der degressiven Abschreibung zu 20 %.",
      "Aufgabe 3: Erläutern Sie, warum Drohverlustrückstellungen in der Steuerbilanz nicht gebildet werden dürfen.",
    ],
  },
  {
    id: "5310215",
    module: "B180",
    title: "Kapitel II: Buchungssätze und Bilanz",
    path: "B180 Jahresabschluss/Vorlesung/B180 Kapitel II Buchungssätze.pdf",
    changed: "2026-10-29",
    pages: [
      "Kapitel II: Buchungssätze und Bilanz. Jeder Geschäftsvorfall berührt mindestens zwei Konten: Soll an Haben.",
      "Aktivtausch, Passivtausch, Aktiv-Passiv-Mehrung und Aktiv-Passiv-Minderung. Beispiel: Kauf einer Maschine auf Ziel: " +
        "Maschinen an Verbindlichkeiten aus Lieferungen und Leistungen.",
    ],
  },
  {
    id: "5300102",
    module: null,
    title: "Prüfungsordnung Bachelor (Auszug)",
    path: "Allgemein/Prüfungsordnung Bachelor.pdf",
    changed: "2026-10-01",
    pages: [
      "§ 13 Bestehen von Prüfungen: Eine Modulprüfung ist bestanden, wenn sie mindestens mit ausreichend (4,0) bewertet wurde.",
      "§ 14 Wiederholung von Prüfungen: Eine nicht bestandene Modulprüfung kann zweimal wiederholt werden. Die zweite " +
        "Wiederholung muss im nächsten Prüfungszeitraum stattfinden.",
    ],
  },
  // Two slide decks of passed modules, too long for the pack's cap (`documentsText`): left out, as a semester at 3 MB leaves some.
  { id: "5208810", module: "E170", title: "Mikroökonomik I: Folien", path: "E170 Mikroökonomik I/Folien/E170 Folien.pdf", changed: "2025-12-01", pages: longPages(40) },
  { id: "5208790", module: "E130", title: "Makroökonomik I: Folien", path: "E130 Makroökonomik I/Folien/E130 Folien.pdf", changed: "2025-11-20", pages: longPages(40, 400, 2) },
];

/** The world's text access: the pack within a cap that leaves the two old decks out, opened as the Worker opens it. */
export async function documentsText(): Promise<() => Promise<TextLoad>> {
  const platform = nodePlatform();
  const built = Date.UTC(2026, 10, 16, 12);
  const recent = await buildTextPack(platform, TEST_KEY, TEST_LINK, DOCUMENT_SOURCES.slice(0, -2), { built });
  const capped = await buildTextPack(platform, TEST_KEY, TEST_LINK, DOCUMENT_SOURCES, { built, maxBytes: (recent?.bytes.length ?? 0) + 200 });
  if (!capped || capped.left !== 2) throw new Error(`documents world: expected 2 documents left out, got ${capped?.left}`);
  const stored = storedText(capped.bytes);
  return async () => {
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored);
    return pack ? { kind: "ok", pack } : { kind: "unreadable" };
  };
}
