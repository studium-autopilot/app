import {
  linkHost,
  type IsoDate,
  type SourceChannel,
  type SourceChannelKind,
  type SourceChannelStatus,
  type SourceGroup,
  type SourceGroupKind,
  type SourceWebsite,
} from "@studium-autopilot/core";
import { windowsWidgetBoard } from "../../native/desktopPlatform";
import { distance, joinParts, wholeWords } from "../../ui/text";
import type { DeviceWord } from "./storageText";

export const GROUP_KIND_LABEL: Readonly<Record<SourceGroupKind, string>> = {
  department: "Fachbereich",
  studentCouncil: "Fachschaft",
  initiative: "Initiative",
  university: "Universität",
  foundation: "Stiftung",
};

export const CHANNEL_KIND_LABEL: Readonly<Record<SourceChannelKind, string>> = {
  web: "Website",
  instagram: "Instagram",
  newsletter: "Newsletter",
  circular: "Rundmail",
};

/** A group the sync doesn't read yet (no channels). */
export const NOT_READ = "Noch nicht gelesen";

/** The groups under their kind, the kinds in the order `quellen.json` first names them. */
export function groupsByKind(groups: readonly SourceGroup[]): { kind: SourceGroupKind; groups: SourceGroup[] }[] {
  const kinds = [...new Set(groups.map((group) => group.kind))];
  return kinds.map((kind) => ({ kind, groups: groups.filter((group) => group.kind === kind) }));
}

/**
 * A channel as its symbol and line show it, and since when it is read: "Wird gelesen · zuletzt heute", "Bald · noch nicht gelesen",
 * "Gestört · zuletzt vor 5 Tagen". A planned one is `dim` (nothing comes from it yet: its symbol greyed as what can't be used), a
 * disturbed one in `warn`.
 */
export function channelState(
  channel: SourceChannel,
  today: IsoDate,
): { text: string; tone: "muted" | "warn"; dim: boolean } {
  const last = channel.lastRead ? `zuletzt ${distance(channel.lastRead, today)}` : null;
  switch (channel.status) {
    case "checked":
      return { text: joinParts("Wird gelesen", last), tone: "muted", dim: false };
    case "soon":
      return { text: joinParts("Bald", "noch nicht gelesen"), tone: "muted", dim: true };
    case "disturbed":
      return { text: joinParts("Gestört", last ?? "noch nie gelesen"), tone: "warn", dim: false };
  }
}

const STATUS_WORD: Readonly<Record<SourceChannelStatus, string>> = {
  checked: "wird gelesen",
  soon: "bald",
  disturbed: "gestört",
};

/** A group row's channels for VoiceOver, which can't see their symbols: "Website wird gelesen, Instagram bald". */
export function channelsSpoken(channels: readonly SourceChannel[]): string {
  if (!channels.length) return NOT_READ;
  return channels.map((channel) => `${CHANNEL_KIND_LABEL[channel.kind]} ${STATUS_WORD[channel.status]}`).join(", ");
}

/** Where a website is, as its row says it and Safari's address bar shows it: the host without "www." ("ffwtuebingen.de"). */
export function websiteHost(url: string): string {
  return (linkHost(url) ?? "").replace(/^www\./, "");
}

/**
 * The host as its row sets it: never hyphenated, and where it must break (the largest text sizes), only before a dot, as
 * addresses are set. A hyphen `typeset` adds ("rethinking-/tue.wordpress.com") or a break after the host's own one reads as
 * part of the address. Invisible marks only: the row's VoiceOver label names the host plainly.
 */
export function websiteHostLine(url: string): string {
  return wholeWords(websiteHost(url).replace(/-/g, "-\u2060").replace(/\./g, "\u200b."));
}

/**
 * A whole web address as it wraps: whole after its scheme, then only before a dot or a slash, never at a hyphen it carries
 * ("https://mcp / .studium-autopilot / .de / /mcp" at AX5). For showing only: the breaks are invisible characters, so what is
 * copied or shared is the address itself, not this.
 */
export function addressLine(url: string): string {
  const at = url.indexOf("://");
  const head = at < 0 ? "" : url.slice(0, at + 3);
  return (
    head +
    wholeWords(url.slice(head.length).replace(/-/g, "-\u2060").replace(/\./g, "\u200b.").replace(/\//g, "\u200b/"))
  );
}

/** A website row for VoiceOver, which also hears that it leaves the app: "Startseite, ffwtuebingen.de, öffnet im Browser". */
export function websiteSpoken(website: SourceWebsite): string {
  return `${website.title}, ${websiteHost(website.url)}, öffnet im Browser`;
}

/**
 * Where hiding a topic or a group shows. On Windows 11 the Store app has widgets (`windowsWidgetBoard`). Android has none, since
 * expo-widgets there can neither open the app from a widget nor keep a timeline.
 */
const TOPIC_PLACES: Readonly<Record<DeviceWord, () => string>> = {
  iPhone: () => "Termine, Heute, Erinnerungen und Widgets",
  iPad: () => "Termine, Heute, Erinnerungen und Widgets",
  Android: () => "Termine, Heute und Erinnerungen",
  PC: () => (windowsWidgetBoard() ? "Termine, Heute, Erinnerungen und Widgets" : "Termine, Heute und Erinnerungen"),
};

/** Whether the central data covers the student's department(s) (before `quellen.json` arrives, `inDepartment` is the fallback). */
export const hasDepartmentSources = (interests: {
  hasDepartmentGroups: boolean;
  groups: readonly unknown[];
  inDepartment: boolean;
}): boolean => interests.hasDepartmentGroups || (!interests.groups.length && interests.inDepartment);

/**
 * What hiding a topic or a group changes, and what it never hides: under the topics' switches. A student whose department has no
 * groups in the central data yet gets another department's Pflicht dates about no module only from the groups they follow; those
 * of a module they take come anyway (core `isFollowed`, `isRelevantEvent`).
 */
export const topicNote = (device: DeviceWord, hasDepartmentSources: boolean): string =>
  `Gilt für ${TOPIC_PLACES[device]()}. ${
    hasDepartmentSources
      ? "Pflichttermine wie Fristen, Prüfungen und Semesterdaten siehst du immer."
      : "Pflichttermine der Universität wie Rückmeldung und Semesterdaten siehst du immer, ebenso Prüfungen und Fristen deiner Kurse. Weitere anderer Fachbereiche siehst du nur, wenn du ihrer Gruppe folgst."
  }`;

/** Under the groups: what the circle does, and what opening a group shows; a tap on iOS, by mouse or keyboard in the Windows app. */
export const groupNote = (desktop: boolean): string =>
  `Mit dem Kreis folgst du einer Gruppe. ${desktop ? "Öffnest du eine Gruppe" : "Tippst du auf eine Gruppe"}, siehst du ihre Webseiten und was der Abgleich von ihr liest.`;
