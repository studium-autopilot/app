import { describe, expect, it } from "vitest";
import { FIRST_TOPIC, settingsView, sidebarWidth, TOPIC_GROUPS, topicHref, topicOf, topicState, TOPICS } from "./topics";

describe("TOPIC_GROUPS", () => {
  it("lists every topic once after the student's own, in the order of TOPICS", () => {
    expect([FIRST_TOPIC, ...TOPIC_GROUPS.flatMap((group) => group.topics)]).toEqual(TOPICS.map((topic) => topic.id));
  });

  it("keeps the list short: a few groups of at most three topics", () => {
    expect(TOPIC_GROUPS.length).toBeLessThanOrEqual(4);
    for (const group of TOPIC_GROUPS) expect(group.topics.length).toBeLessThanOrEqual(3);
  });
});

describe("topicOf", () => {
  it("finds a topic by its route's name, also from a repeated parameter", () => {
    expect(topicOf("mitteilungen")?.title).toBe("Mitteilungen");
    expect(topicOf(["darstellung"])?.title).toBe("Darstellung");
  });

  it("finds none for a name that isn't a topic", () => {
    expect(topicOf(undefined)).toBeUndefined();
    expect(topicOf("einstellungen")).toBeUndefined();
  });

  it("names each topic's page under /einstellungen", () => {
    expect(topicHref("uni-login")).toBe("/einstellungen/uni-login");
  });
});

describe("settingsView", () => {
  it("shows an iPad the list beside the first topic until one is chosen", () => {
    expect(settingsView(true, undefined, false)).toEqual({ kind: "split", topic: topicOf(FIRST_TOPIC) });
    expect(settingsView(true, "nichts", true)).toEqual({ kind: "split", topic: topicOf(FIRST_TOPIC) });
  });

  it("keeps an iPad's choice from the list's route and from a topic's own route", () => {
    expect(settingsView(true, "darstellung", false)).toEqual({ kind: "split", topic: topicOf("darstellung") });
    expect(settingsView(true, "ueber", true)).toEqual({ kind: "split", topic: topicOf("ueber") });
  });

  it("shows an iPhone the list, and a topic's route its page with back through the history", () => {
    expect(settingsView(false, undefined, false)).toEqual({ kind: "list" });
    expect(settingsView(false, "quellen", true)).toEqual({ kind: "topic", topic: topicOf("quellen"), back: "history" });
  });

  it("shows an iPad's choice alone in a narrow window, with back to the list in place", () => {
    expect(settingsView(false, "daten", false)).toEqual({ kind: "topic", topic: topicOf("daten"), back: "list" });
  });

  it("shows the list for a link to a topic that doesn't exist", () => {
    expect(settingsView(false, "alt", true)).toEqual({ kind: "list" });
  });
});

describe("sidebarWidth", () => {
  it("gives the sidebar about a third of an iPad, between 272 and 360 pt", () => {
    expect(sidebarWidth(1366, false)).toBe(360);
    expect(sidebarWidth(1032, false)).toBe(310);
    expect(sidebarWidth(820, false)).toBe(272);
    expect(sidebarWidth(744, false)).toBe(272);
  });

  it("widens it at the accessibility text sizes", () => {
    expect(sidebarWidth(1366, true)).toBe(460);
    expect(sidebarWidth(820, true)).toBe(328);
  });
});

describe("topicState", () => {
  const base = { login: "verified", notifications: "on", central: "current", followedGroups: 4 } as const;

  it("says the Uni-Login's state, in the accent while it waits for the student and in warn on a problem", () => {
    expect(topicState("uni-login", base)).toEqual({ text: "Verbunden", tone: "muted" });
    expect(topicState("uni-login", { ...base, login: "none" })).toEqual({ text: "Eintragen", tone: "accent" });
    expect(topicState("uni-login", { ...base, login: "rejected" })).toEqual({ text: "Fehler", tone: "warn" });
    expect(topicState("uni-login", { ...base, login: "paused" })).toEqual({ text: "Pause", tone: "warn" });
  });

  it("says whether notifications are on, in warn while iOS has them off", () => {
    expect(topicState("mitteilungen", base)).toEqual({ text: "An", tone: "muted" });
    expect(topicState("mitteilungen", { ...base, notifications: "undetermined" })).toEqual({ text: "Aus", tone: "muted" });
    expect(topicState("mitteilungen", { ...base, notifications: "denied" })).toEqual({ text: "Aus", tone: "warn" });
    expect(topicState("mitteilungen", { ...base, notifications: "denied", desktop: false })).toEqual({ text: "Aus", tone: "warn" });
  });

  it("Mitteilungen in the Windows app: off, never a problem, since it has none to turn on", () => {
    expect(topicState("mitteilungen", { ...base, notifications: "denied", desktop: true })).toEqual({ text: "Aus", tone: "muted" });
  });

  it("counts the groups followed, as the old row did", () => {
    expect(topicState("quellen", base)).toEqual({ text: "4 Gruppen", tone: "muted" });
    expect(topicState("quellen", { ...base, followedGroups: 1 })).toEqual({ text: "1 Gruppe", tone: "muted" });
    expect(topicState("quellen", { ...base, followedGroups: 0 })).toEqual({ text: "Keine", tone: "muted" });
  });

  it("shows a failed refresh of the central data before Unterlagen und Daten is opened", () => {
    expect(topicState("daten", { ...base, central: "failed" })).toEqual({ text: "Fehler", tone: "warn" });
    expect(topicState("daten", { ...base, central: "stale" })).toBeNull();
  });

  it("shows KI-Assistenten's state as the connector gives it", () => {
    expect(topicState("ki", { ...base, assistant: { text: "Neu", tone: "warn" } })).toEqual({ text: "Neu", tone: "warn" });
    expect(topicState("ki", base)).toBeNull();
  });

  it("leaves the other topics without a state", () => {
    for (const id of ["angaben", "daten", "darstellung", "ueber"] as const) expect(topicState(id, base)).toBeNull();
  });
});
