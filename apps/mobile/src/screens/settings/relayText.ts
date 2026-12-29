/**
 * The words of the relay in Einstellungen › Unterlagen und Daten and in its sheet `/abgleich`:
 * the consent, all of it before a button sends anything (what goes, where, who can read it, what never goes, that every device
 * counts, how it ends), the row's second line in every state, a sentence per failed step, and the confirm dialogs. iCloud's row
 * keeps its own words (`syncText.ts`). The privacy policy says the same (`docs/datenschutz.md`).
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { RowKind } from "../../data/userRows";
import type { RelayFailure, RelayStatus } from "../../state/relay";
import { count, instant, joinParts, pastDate } from "../../ui/text";
import { thisDevice, type DeviceWord } from "./storageText";

/**
 * What each kind of the student's data that goes is called in the consent's first part: every `user_row` kind, the documents'
 * acknowledgments and the learning log. A kind added to `RowKind` fails the typecheck here until the consent names it.
 */
export const SYNCED_KIND_WORDS: Readonly<Record<RowKind | "documentSeen" | "learningEvent", string>> = {
  profile: "Deine Angaben",
  module: "Module und Noten",
  keySkillCourse: "eigene Kurse",
  eventState: "was du bei Terminen abgehakt, notiert oder ausgeblendet hast",
  ownEvent: "eigene Termine",
  hiddenSeries: "was du bei Terminen abgehakt, notiert oder ausgeblendet hast",
  followedGroup: "die Gruppen, denen du folgst",
  hiddenTopic: "ausgeblendete Themen",
  groupChoice: "deine Übungsgruppen",
  todo: "To-dos",
  tick: "dein Lernplan",
  setting: "dein Lernplan",
  chapterList: "dein Lernplan",
  deck: "deine Karteikarten",
  note: "deine Karteikarten",
  board: "deine eigenen Seiten",
  boardEntry: "was du dort einträgst",
  learningEvent: "deiner Lernhistorie",
  documentSeen: "welche Unterlagen du schon gesehen hast",
};

/** What never goes, as the consent's fourth part names it (Never). */
export const NEVER_WORDS: readonly string[] = [
  "Uni-Login",
  "Mails",
  "Unterlagen",
  "Kalender-Links",
  "KI-Assistenten",
  "Einstellungen dieses Geräts",
];

/**
 * When a space with one device ends (docs/relay.md › Retention): one of class `open` 24 hours after it was left with one
 * (`OPEN.loneMs`), every other after 7 days (`DAYS.lone`); `relayText.test.ts` holds the words to the server's limits.
 */
const LONE_END = { open: "24 Stunden", attested: "7 Tagen" } as const;

/** The end of this device's space alone: its class's, as the last listing said; not known yet, both. */
const loneEnd = (open: boolean | null): string =>
  open === null ? `${LONE_END.open} oder ${LONE_END.attested}` : open ? LONE_END.open : LONE_END.attested;

/**
 * The consent, worded for the device that shows it (design §5): one that sets the sync up draws the key; one that joins gets the key
 * with the code. Everything else is the same on every device kind, the end of a space with one device too: before the space exists
 * no device knows its class (an iPhone or an Android falls back to `open` where its attestation is unsupported, off or refused, a PC
 * has only `open`), so the consent names both ends, and the row says which (`loneEnd`).
 */
export function relayConsentParts(device: "sets-up" | "joins"): readonly { label: string; text: string }[] {
  const key =
    device === "sets-up"
      ? "Der Schlüssel entsteht auf dem Gerät, das den Abgleich einrichtet, und verlässt deine Geräte nie unverschlüsselt."
      : "Der Schlüssel kommt mit dem Code von deinem anderen Gerät und verlässt deine Geräte nie unverschlüsselt.";
  // Only a device that can set a space up has the button that shuts a removed device out; one that joins (a PC) points to it.
  const shutOut =
    device === "sets-up"
      ? "„Alle Geräte trennen und neu verbinden“"
      : "„Alle Geräte trennen und neu verbinden“ auf deinem iPhone oder iPad";
  return [
    {
      label: "Was geht",
      text:
        "Deine Angaben, Module und Noten, eigene Kurse, To-dos, eigene Termine und was du bei Terminen abgehakt, notiert oder " +
        "ausgeblendet hast, deine Übungsgruppen, die Gruppen, denen du folgst, ausgeblendete Themen, dein Lernplan, deine " +
        "Karteikarten mit deiner Lernhistorie, welche Unterlagen du schon gesehen hast, und deine eigenen Seiten mit allem, was du " +
        "dort einträgst, auch Angaben zu deiner Gesundheit wie dein Gewicht.",
    },
    {
      label: "Wohin",
      text: "Verschlüsselt an unseren Server (mcp.studium-autopilot.de, bei Cloudflare in der EU), damit deine anderen Geräte sie abholen.",
    },
    {
      label: "Wer es lesen kann",
      text:
        `Nur deine verbundenen Geräte. ${key} Ein Gerät, das du entfernst, behält den Schlüssel; ganz ausschließen kannst du es ` +
        `mit ${shutOut}. Wir sehen nur, dass verschlüsselte Dateien da sind, wie groß sie ungefähr ` +
        "sind, wie viele Geräte verbunden sind und an welchem Tag zuletzt etwas geschrieben wurde. Cloudflare speichert wie bei " +
        "jedem Abruf deine IP-Adresse und die Uhrzeit, mindestens 31 Tage.",
    },
    {
      label: "Was nie geht",
      text: "Dein Uni-Login, deine Mails, deine Unterlagen, die Kalender-Links, die Verbindung mit einem KI-Assistenten und die Einstellungen dieses Geräts.",
    },
    {
      label: "Jedes Gerät zählt",
      text:
        "Deine Lernhistorie kommt nur von Geräten an, die verbunden sind oder waren, solange der Abgleich besteht. Verbinde jedes " +
        "Gerät, auf dem du lernst. Richtest du den Abgleich neu ein, fehlt späteren Geräten die Lernhistorie von Geräten, die du " +
        "nicht wieder verbindest.",
    },
    {
      label: "Beenden",
      text:
        "Ausschalten auf dem letzten Gerät oder „Vom Server löschen“ löscht alles auf unserem Server. Nach 90 Tagen ohne Abgleich " +
        `löschen wir es von selbst, mit nur einem Gerät schon nach ${loneEnd(null)}. Verlierst du alle ` +
        "Geräte, ist es nicht wiederherstellbar.",
    },
  ];
}

/** The consent on the iPhone and iPad, which can set the sync up. */
export const RELAY_CONSENT_PARTS = relayConsentParts("sets-up");

export const RELAY_TITLE = "Über unseren Server abgleichen";

/** The consent to own pages alone, for a student who agreed to the rest before pages existed; the same promises as in the parts above. */
export const PAGES_CONSENT = {
  button: "Eigene Seiten mit abgleichen",
  title: "Eigene Seiten mit abgleichen?",
  text:
    "Dann gehen auch deine eigenen Seiten mit allem, was du dort einträgst, auch Angaben zu deiner Gesundheit wie dein Gewicht, " +
    "über unseren Server zu deinen anderen Geräten. Sie sind Ende-zu-Ende verschlüsselt: Lesen können sie nur deine verbundenen Geräte.",
  action: "Zustimmen",
} as const;

/** The name this device gets in the device list: from its type, never typed ("Android" on Android). */
export const relayLabel = (device: DeviceWord): string => (device === "PC" ? "Windows-PC" : device);

/** Under "Code anzeigen": the other kinds of device first, then another of this one's. */
export const ADD_DEVICE_DETAIL: Readonly<Record<DeviceWord, string>> = {
  iPhone: "Für dein iPad, deinen PC oder ein weiteres iPhone",
  iPad: "Für dein iPhone, deinen PC oder ein weiteres iPad",
  PC: "Für dein iPhone, dein iPad oder einen weiteren PC",
  Android: "Für dein iPhone, dein iPad, deinen PC oder ein weiteres Android-Gerät",
};

/**
 * Which follow-up the row offers: `expired` (the server took the lone space after its 24 hours or 7 days: "Neu einrichten"),
 * `removed` and `no-key` ("Neu verbinden"); null for none.
 */
export type RelayEnd = "expired" | "removed" | "no-key" | null;

/** The row's second line, in `warn` where the student should know; and its follow-up. */
export function relayDetail(
  status: RelayStatus,
  demo: boolean,
  device: DeviceWord,
  today: IsoDate,
): { text: string; warn: boolean; end: RelayEnd } {
  const line = (text: string, warn = true, end: RelayEnd = null) => ({ text, warn, end });
  if (demo) return line("Nicht im Demo-Modus", false);
  if (!status.on) return line("Mit deinem PC und deinen anderen Geräten, Ende-zu-Ende verschlüsselt", false);
  const alone = status.devices === 1;
  switch (status.problem) {
    case "offline":
      return line(`Offline, deine Änderungen warten auf ${thisDevice(device)}.`);
    case "writes-paused":
      return line("Unser Server ist für heute ausgelastet, deine Änderungen warten bis morgen.");
    case "paused":
      return line("Unser Server ist für heute ausgelastet.");
    case "full":
      return alone ? line("Wartet auf dein zweites Gerät", false) : line("Speicher auf dem Server voll.");
    case "removed":
      // The server keeps no record of a deleted space: alone, its end is the 24 hours or 7 days without a second device.
      return alone
        ? line(
            "Der Abgleich wurde beendet, weil kein zweites Gerät dazukam. Deine Daten sind auf diesem Gerät.",
            true,
            "expired",
          )
        : line("Dieses Gerät wurde entfernt. Neu verbinden?", true, "removed");
    case "no-key":
      return line("Schlüssel fehlt (Gerät wiederhergestellt). Neu verbinden?", true, "no-key");
    case "newer-app":
      return line("Ein anderes Gerät hat eine neuere Version der App. Aktualisiere sie hier.");
    case "unavailable":
      return line("Unser Server antwortet gerade nicht wie erwartet.");
    default:
      break;
  }
  if (alone) return line(`Noch kein zweites Gerät. Ohne eins endet der Abgleich nach ${loneEnd(status.open)}.`, false);
  const devices = status.devices === null ? null : count(status.devices, "Gerät", "Geräte");
  if (status.lastSyncAt !== null)
    return line(joinParts("Über unseren Server", `zuletzt ${instant(status.lastSyncAt, today)}`, devices), false);
  return line(status.running ? "Gleicht über unseren Server ab …" : joinParts("Über unseren Server", devices), false);
}

/**
 * One sentence per step that didn't work, under the code field or as a toast: each names its own cause, so no two are the same
 * (`relayText.test.ts`). Only `attest`, App Attest's, names Apple: every other reason reaches devices of any kind.
 */
export const RELAY_FAILURE_TEXT: Readonly<Record<RelayFailure, string>> = {
  offline: "Unser Server ist nicht erreichbar. Versuch es gleich noch einmal.",
  removed: "Dieses Gerät gehört nicht mehr zum Abgleich.",
  paused: "Unser Server ist für heute ausgelastet.",
  "new-devices": "Gerade ist kein Platz für neue Geräte. Versuch es morgen wieder.",
  "open-full":
    "Auf unserem Server ist gerade kein Platz für einen neuen Abgleich. Verbinde dieses Gerät mit einem Code von deinem anderen Gerät oder versuch es später noch einmal.",
  "devices-full": "Es sind schon 8 Geräte verbunden. Entferne zuerst eines.",
  "joins-today": "Für heute sind genug Codes erstellt. Versuch es morgen wieder.",
  "no-join": "Dieser Code gilt nicht. Lass dir auf deinem anderen Gerät einen neuen zeigen.",
  "gate-off":
    "Einrichten ist auf unserem Server gerade ausgeschaltet. Verbinde dieses Gerät mit einem Code von deinem anderen Gerät.",
  "proof-refused": "Unser Server hat die Bestätigung dieses Geräts abgelehnt. Versuch es noch einmal.",
  "challenge-expired": "Die Bestätigung dieses Geräts hat zu lange gedauert. Versuch es noch einmal.",
  "challenge-used": "Diese Bestätigung wurde schon einmal verwendet. Versuch es noch einmal.",
  proof: "Unser Server hat dieses Gerät nicht angenommen.",
  code: "Ein Code hat 20 Ziffern und Buchstaben.",
  attest: "Apple hat dieses Gerät gerade nicht bestätigt. Versuch es später noch einmal.",
  "other-attest": "Die Bestätigung dieses Geräts ist gerade nicht gelungen. Versuch es später noch einmal.",
  work: "Unser Server verlangt eine Bestätigung, die dieses Gerät nicht leisten kann. Gib einen Code von deinem anderen Gerät ein.",
  broken: "Das hat nicht geklappt. Auf diesem Gerät ist nichts geändert.",
  server: "Unser Server hat anders geantwortet als erwartet.",
  demo: "Nicht im Demo-Modus.",
  unsupported: "Hier geht nur „Code eingeben“: Richte den Abgleich auf einem anderen Gerät ein.",
  "no-key": "Auf diesem Gerät fehlt der Schlüssel. Verbinde es mit einem Code neu.",
};

/** The confirm dialogs: a title and what happens. */
export const RELAY_CONFIRM = {
  // A PC can't set a space up, so it has no "Alle Geräte trennen und neu verbinden": the text says where that button is.
  remove: (label: string, device: DeviceWord) => ({
    title: `${label} entfernen?`,
    text:
      "Es gleicht dann nicht mehr ab. Den Schlüssel behält es: Ganz ausschließen kannst du es mit „Alle Geräte trennen und neu " +
      (device === "PC" ? "verbinden“ auf deinem iPhone oder iPad." : "verbinden“."),
    action: "Entfernen",
  }),
  reconnect: {
    title: "Alle Geräte trennen?",
    text:
      "Alles auf unserem Server wird gelöscht, und dieses Gerät richtet den Abgleich mit einem neuen Schlüssel neu ein. Verbinde " +
      "deine anderen Geräte danach mit einem Code. Späteren Geräten fehlt die Lernhistorie von Geräten, die du nicht wieder verbindest.",
    action: "Trennen und neu verbinden",
  },
  delete: {
    title: "Vom Server löschen?",
    text: "Das löscht alles auf unserem Server und trennt alle deine Geräte. Deine Daten bleiben auf deinen Geräten.",
    action: "Löschen",
  },
  offLast: {
    title: "Abgleich ausschalten?",
    text: "Dies ist dein letztes verbundenes Gerät: Ausschalten löscht alles auf unserem Server. Deine Daten bleiben auf diesem Gerät.",
    action: "Ausschalten",
  },
  offOne: {
    title: "Abgleich ausschalten?",
    text: "Dieses Gerät verlässt den Abgleich. Deine anderen Geräte gleichen weiter ab.",
    action: "Ausschalten",
  },
} as const;

/** The code card's line under the code: who came with it, or that it waits. */
export function joinedLine(joined: readonly string[]): { text: string; joined: boolean } {
  return joined.length
    ? { text: `Neues Gerät: ${joinParts(...joined)}`, joined: true }
    : { text: "Wartet auf dein anderes Gerät", joined: false };
}

/** After a join, on the joining device: the device whose code it was. */
export const connectedText = (by: string | null): string => (by ? `Verbunden mit: ${by}` : "Verbunden");

/** A device in the list: when it was last seen, this one named so. */
export function memberMeta(member: { self: boolean; seen: string }, today: IsoDate): string {
  if (member.self) return "Dieses Gerät";
  return member.seen === today ? "Heute gesehen" : `Zuletzt ${pastDate(member.seen as IsoDate, today)}`;
}
