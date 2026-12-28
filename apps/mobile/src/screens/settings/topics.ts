import type { SFSymbol } from "expo-symbols";
import type { ConnectionsSnapshot } from "../../state/connections";
import { LOGIN_STATE_WORD } from "../../runtime/refreshLabels";
import type { SettingTone } from "../../ui";
import { count } from "../../ui/text";

/** The topics of Einstellungen, each a page of its own (`/einstellungen/<id>`), in the list's order. */
export const TOPICS = [
  { id: "angaben", title: "Deine Angaben", symbol: "person" },
  { id: "quellen", title: "Quellen und Interessen", symbol: "line.3.horizontal.decrease.circle" },
  { id: "mitteilungen", title: "Mitteilungen", symbol: "bell" },
  { id: "uni-login", title: "Uni-Login", symbol: "key" },
  { id: "ki", title: "KI-Assistenten", symbol: "bubble.left.and.text.bubble.right" },
  { id: "notion", title: "Notion", symbol: "square.and.pencil" },
  { id: "daten", title: "Unterlagen und Daten", symbol: "folder" },
  { id: "darstellung", title: "Darstellung", symbol: "circle.lefthalf.filled" },
  { id: "ueber", title: "Über die App", symbol: "info.circle" },
] as const satisfies readonly { id: string; title: string; symbol: SFSymbol }[];

export type Topic = (typeof TOPICS)[number];
export type TopicId = Topic["id"];

/**
 * The student's own topic, which leads the list on its own as the owner leads iOS's Settings (Philip's screenshots, 18.11.), and
 * the one an iPad shows beside the list until the student picks another.
 */
export const FIRST_TOPIC: TopicId = "angaben";

/**
 * The other topics in groups under their labels, as iOS's Settings groups its topics: which dates the study shows and what
 * rings, the connections to the university and the data, the app itself.
 */
export const TOPIC_GROUPS: readonly { label: string; topics: readonly TopicId[] }[] = [
  { label: "Studium", topics: ["quellen", "mitteilungen"] },
  { label: "Verbindungen", topics: ["uni-login", "ki", "notion", "daten"] },
  { label: "App", topics: ["darstellung", "ueber"] },
];

/** The topic a route's `thema` names; a link to one that doesn't exist names none. */
export function topicOf(thema: string | string[] | undefined): Topic | undefined {
  const id = Array.isArray(thema) ? thema[0] : thema;
  return TOPICS.find((topic) => topic.id === id);
}

/** The path of a topic's page. */
export function topicHref(id: TopicId): `/einstellungen/${TopicId}` {
  return `/einstellungen/${id}`;
}

/**
 * What Einstellungen shows: on an iPad (`regular`) the list beside the chosen topic's page, the first topic until one is chosen;
 * on an iPhone the list, or a topic's page that its route names. A topic's own route goes back through the history; an iPad's
 * choice (`?thema=` on the list's route) that a narrower window now shows alone goes back to the list in place.
 */
export type SettingsView =
  | { kind: "split"; topic: Topic }
  | { kind: "list" }
  | { kind: "topic"; topic: Topic; back: "history" | "list" };

export function settingsView(
  regular: boolean,
  thema: string | string[] | undefined,
  topicRoute: boolean,
): SettingsView {
  const topic = topicOf(thema);
  if (regular) return { kind: "split", topic: topic ?? TOPICS.find((t) => t.id === FIRST_TOPIC) ?? TOPICS[0] };
  return topic ? { kind: "topic", topic, back: topicRoute ? "history" : "list" } : { kind: "list" };
}

/**
 * The iPad's sidebar for a window `width` points wide: about a third of it, as iPadOS's Settings has it, 272 to 360 pt, so the
 * longest topic ("Unterlagen und Daten") stays on one line, on a 13" iPad also "Quellen und Interessen" with "4 Gruppen" beside
 * it, and the topic beside the list keeps the larger part; wider at the accessibility sizes, where the names wrap.
 */
export function sidebarWidth(width: number, largeText: boolean): number {
  const [share, min, max] = largeText ? [0.4, 320, 460] : [0.3, 272, 360];
  return Math.round(Math.min(max, Math.max(min, width * share)));
}

export interface TopicStateInput {
  login: ConnectionsSnapshot["uniLogin"]["state"];
  notifications: ConnectionsSnapshot["notifications"];
  central: ConnectionsSnapshot["central"]["state"];
  /** How many of the known groups the student follows. */
  followedGroups: number;
  /** KI-Assistenten's state (`assistantState`). */
  assistant?: { text: string; tone: SettingTone };
  /** Notion's state (`notionTopicState`). */
  notion?: { text: string; tone: SettingTone } | null;
  /** The Windows app's screens (`desktopScreens`), whose Mitteilungen are always off: nothing the student could set. */
  desktop?: boolean;
}

/**
 * The state a topic's row carries in the list, as iOS's Settings shows Wi-Fi's network: only where it tells something at a
 * glance, and in `warn` where something is wrong, so a problem shows before the topic is opened.
 */
export function topicState(id: TopicId, input: TopicStateInput): { text: string; tone: SettingTone } | null {
  switch (id) {
    case "uni-login": {
      const problem = input.login === "rejected" || input.login === "interactive" || input.login === "paused";
      return {
        text: LOGIN_STATE_WORD[input.login],
        tone: problem ? "warn" : input.login === "none" ? "accent" : "muted",
      };
    }
    case "mitteilungen":
      if (input.notifications === "unknown") return null;
      // Turned off in iOS's settings is a problem the student can fix there; the Windows app has none to turn on.
      return input.notifications === "on"
        ? { text: "An", tone: "muted" }
        : { text: "Aus", tone: input.notifications === "denied" && !input.desktop ? "warn" : "muted" };
    case "quellen":
      return { text: input.followedGroups ? count(input.followedGroups, "Gruppe", "Gruppen") : "Keine", tone: "muted" };
    case "ki":
      return input.assistant ?? null;
    case "notion":
      return input.notion ?? null;
    case "daten":
      // Only the central data's failure: a problem the old page showed at once, on its Zentrale Daten row.
      return input.central === "failed" ? { text: "Fehler", tone: "warn" } : null;
    default:
      return null;
  }
}
