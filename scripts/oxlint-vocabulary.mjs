// `sa/vocabulary`: the app says one word for one thing (Philip's word list).
// Each entry: a phrase students must not see, and what the app says instead. Matched in string literals, template text
// and JSX text of the app's screens; identifiers and comments are free.
export const BANNED_WORDS = [
  [/\bJetzt holen\b|\bSynchronisieren\b|\bNeu laden\b/, "Aktualisieren"],
  [/\bLeistungspunkte\b|\bCredits\b/, "ECTS"],
  [/\bKlausurtermin|\bKlausurphase/, "Prüfung, Prüfungsphase, Haupttermin, Nachholtermin"],
  [/\bFS \d/, "1. Fachsemester, short 1. FS"],
  [/\bNotenschnitt|\bWunschnote/, "Gesamtnote, Zielnote"],
  [/\bGr\. \d/, "Übungsgruppe, short Gruppe 4"],
  [/\bAnmeldung prüfen\b/, "verbunden, neu verbinden (ILIAS, Alma)"],
  [/\bZugangsdaten\b|\bUni-Zugang\b|\bKennwort\b/, "Uni-Login, Passwort"],
  [/\bFerien\b/, "vorlesungsfrei, Weihnachtspause"],
  [/\bWochenplan\b|\bWochenansicht\b/, "Woche (the grid on Heute), Stundenplan (Alma's data)"],
  [/\bnoch kein Termin\b/i, "Termin folgt"],
  [/\bGerücht|\blaut WhatsApp\b|\bunbestätigt\b/, "inoffiziell"],
  [/\bPersonalisieren\b/, "Deine Angaben (empty: Eintragen)"],
  [/\bMaterialien\b/, "Unterlagen"],
];

function check(context, node, text) {
  for (const [pattern, say] of BANNED_WORDS) {
    const hit = typeof text === "string" ? text.match(pattern) : null;
    if (hit) context.report({ node, message: `Students read "${say}" for this, not "${hit[0]}".` });
  }
}

export const vocabularyRule = {
  create(context) {
    return {
      Literal(node) {
        check(context, node, node.value);
      },
      TemplateElement(node) {
        check(context, node, node.value.cooked ?? node.value.raw);
      },
      JSXText(node) {
        check(context, node, node.value);
      },
    };
  },
};
