import type { SourceGroup } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { keepParts } from "../../ui/format";
import { typeset } from "../../ui/typeset";
import { addressLine, channelsSpoken, channelState, groupNote, groupsByKind, topicNote, websiteHost, websiteHostLine, websiteSpoken } from "./sourceText";

const TODAY = "2026-11-18";

describe("Quellen", () => {
  it("lists the groups under their kind, the kinds as the file first names them", () => {
    const group = (id: string, kind: SourceGroup["kind"]): SourceGroup => ({ id, name: id, kind, channels: [] });
    const groups = [group("fachbereich", "department"), group("fachschaft", "studentCouncil"), group("wiso", "department"), group("exceed", "initiative")];
    expect(groupsByKind(groups).map(({ kind, groups: ofKind }) => [kind, ofKind.map((g) => g.id)])).toEqual([
      ["department", ["fachbereich", "wiso"]],
      ["studentCouncil", ["fachschaft"]],
      ["initiative", ["exceed"]],
    ]);
    expect(groupsByKind([])).toEqual([]);
  });

  it("says of each channel whether it is read, and since when", () => {
    expect(channelState({ kind: "web", status: "checked", lastRead: TODAY }, TODAY)).toEqual({ text: "Wird gelesen · zuletzt heute", tone: "muted", dim: false });
    expect(channelState({ kind: "web", status: "checked" }, TODAY)).toEqual({ text: "Wird gelesen", tone: "muted", dim: false });
    expect(channelState({ kind: "instagram", status: "soon" }, TODAY)).toEqual({ text: "Bald · noch nicht gelesen", tone: "muted", dim: true });
    expect(channelState({ kind: "newsletter", status: "disturbed", lastRead: "2026-11-13" }, TODAY)).toEqual({ text: "Gestört · zuletzt vor 5 Tagen", tone: "warn", dim: false });
    expect(channelState({ kind: "circular", status: "disturbed" }, TODAY)).toEqual({ text: "Gestört · noch nie gelesen", tone: "warn", dim: false });
  });

  it("names the channels in words for VoiceOver", () => {
    expect(
      channelsSpoken([
        { kind: "web", status: "checked", lastRead: "2026-11-08" },
        { kind: "instagram", status: "soon" },
        { kind: "newsletter", status: "disturbed" },
      ]),
    ).toBe("Website wird gelesen, Instagram bald, Newsletter gestört");
    expect(channelsSpoken([])).toBe("Noch nicht gelesen");
  });

  it("names a website by its host without www, as Safari's address bar does, and says it leaves the app", () => {
    expect(websiteHost("https://www.ffwtuebingen.de/blank-3")).toBe("ffwtuebingen.de");
    expect(websiteHost("https://uni-tuebingen.de/studium/studienorganisation/")).toBe("uni-tuebingen.de");
    expect(websiteHost("https://rethinkingtue.wordpress.com/")).toBe("rethinkingtue.wordpress.com");
    expect(websiteSpoken({ url: "https://www.studienstiftung.de/", title: "Startseite" })).toBe("Startseite, studienstiftung.de, öffnet im Browser");
  });

  it("sets a host unhyphenated, breaking only before its dots", () => {
    const line = websiteHostLine("https://rethinkingtue.wordpress.com/");
    expect(typeset(keepParts(line))).toBe(line);
    expect(line.replace(/[\u2060\u200b]/g, "")).toBe("rethinkingtue.wordpress.com");
    expect(line.split("\u200b")).toEqual(["rethinkingtue\u2060", ".wordpress", ".com"]);
    expect(websiteHostLine("https://www.wiwi-netzwerk.com/")).toBe("wiwi-\u2060netzwerk\u200b.com");
    expect(typeset(keepParts(websiteHostLine("https://www.deutschlandstipendium.de/")))).not.toContain("\u00ad");
  });

  it("sets a whole address whole after its scheme, breaking only before its dots and slashes", () => {
    const line = addressLine("https://mcp.studium-autopilot.de/mcp");
    expect(line.replace(/[\u2060\u200b]/g, "")).toBe("https://mcp.studium-autopilot.de/mcp");
    expect(line.split("\u200b").map((part) => part.replace(/\u2060/g, ""))).toEqual(["https://mcp", ".studium-autopilot", ".de", "/mcp"]);
    expect(typeset(line)).not.toContain("\u00ad");
  });
});

describe("the notes under topics and groups", () => {
  it("on Android name reminders but no widgets, which it lacks", () => {
    expect(topicNote("Android")).toBe("Gilt für Termine, Heute und Erinnerungen. Pflichttermine wie Fristen, Prüfungen und Semesterdaten siehst du immer.");
  });

  it("on iOS name reminders and widgets, and a tap on a group", () => {
    expect(topicNote("iPhone")).toBe("Gilt für Termine, Heute, Erinnerungen und Widgets. Pflichttermine wie Fristen, Prüfungen und Semesterdaten siehst du immer.");
    expect(topicNote("iPad")).toBe(topicNote("iPhone"));
    expect(groupNote(false)).toBe("Mit dem Kreis folgst du einer Gruppe. Tippst du auf eine Gruppe, siehst du ihre Webseiten und was der Abgleich von ihr liest.");
  });

  it("in the Windows app name neither reminders and widgets, which it lacks, nor a tap", () => {
    expect(topicNote("PC")).toBe("Gilt für Termine und Heute. Pflichttermine wie Fristen, Prüfungen und Semesterdaten siehst du immer.");
    expect(groupNote(true)).toBe("Mit dem Kreis folgst du einer Gruppe. Öffnest du eine Gruppe, siehst du ihre Webseiten und was der Abgleich von ihr liest.");
  });
});
