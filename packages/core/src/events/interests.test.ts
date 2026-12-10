import { describe, expect, it } from "vitest";
import { deadline, event } from "../study/testFixtures";
import { DEFAULT_FOLLOWED_GROUPS, followedGroups, isFollowed, type Interests } from "./interests";
import type { EventTopic } from "./types";

const interests = (followed: string[], hidden: EventTopic[] = []): Interests => ({ followedGroups: new Set(followed), hiddenTopics: new Set(hidden) });

describe("interests", () => {
  const talk = event({ start: "2026-11-20", title: "Vortrag", groupId: "studium-generale", topic: "engagement" });
  const sport = deadline("2026-11-12", "Buchungsstart", { groupId: "hochschulsport", topic: "leisure" });
  const registration = deadline("2026-12-07", "Prüfungsanmeldung", { groupId: "pruefungsamt", topic: "required" });
  const loose = event({ start: "2026-11-25", title: "Stipendientag", topic: "scholarshipsAbroad" });
  const plain = event({ start: "2026-11-26", title: "Ohne Gruppe und Thema" });

  it("let a group's dates through only while the student follows it", () => {
    expect(isFollowed(talk, interests([]))).toBe(false);
    expect(isFollowed(talk, interests(["studium-generale"]))).toBe(true);
    expect(isFollowed(plain, interests([]))).toBe(true);
  });

  it("hide whole topics, but never a required date, whoever organises it", () => {
    expect(isFollowed(sport, interests(["hochschulsport"], ["leisure"]))).toBe(false);
    expect(isFollowed(loose, interests([], ["scholarshipsAbroad"]))).toBe(false);
    expect(isFollowed(loose, interests([]))).toBe(true);
    expect(isFollowed(registration, interests([], ["required"]))).toBe(true);
  });

  it("follow the default groups until the student decides otherwise", () => {
    expect([...followedGroups(new Map())]).toEqual(DEFAULT_FOLLOWED_GROUPS);
    const chosen = followedGroups(new Map([["fachschaft", false], ["studium-generale", true]]));
    expect([...chosen].sort()).toEqual(["fachbereich", "pruefungsamt", "studium-generale", "universitaet"]);
  });
});
