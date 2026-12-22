import { describe, expect, it } from "vitest";
import { event } from "../study/testFixtures";
import {
  followedGroups,
  groupDepartmentsOf,
  hasDepartmentGroups,
  isFollowed,
  type Interests,
  type SourceGroupMeta,
} from "./interests";
import type { StudyEvent } from "./types";

const examRegistration = event({
  start: "2026-12-07",
  title: "Prüfungsanmeldung Haupttermin WS 2026/27",
  category: "deadline",
  groupId: "pruefungsamt",
  topic: "required",
});
const focusTalk = event({
  start: "2027-01-18",
  title: "Infoveranstaltung: Schwerpunktbereiche im Bachelor",
  groupId: "fachbereich",
  topic: "required",
});
const councilMeeting = event({
  start: "2026-12-14",
  title: "Fachschaftssitzung",
  groupId: "fachschaft",
  topic: "engagement",
});
const reEnrolment = event({
  start: "2027-01-15",
  title: "Rückmeldung für das SS 2027",
  category: "deadline",
  groupId: "universitaet",
  topic: "required",
});
const moduleExam = event({
  start: "2027-02-01",
  title: "Klausur E313",
  category: "exam",
  moduleCode: "E313",
  groupId: "pruefungsamt",
  topic: "required",
});
const ALL = [examRegistration, focusTalk, councilMeeting, reEnrolment, moduleExam];

function interests(inDepartment: boolean, choices: [string, boolean][] = []): Interests {
  return { followedGroups: followedGroups(new Map(choices), inDepartment), hiddenTopics: new Set(), inDepartment };
}

const titles = (events: readonly StudyEvent[], of: Interests) =>
  events.filter((e) => isFollowed(e, of)).map((e) => e.title);

describe("isFollowed", () => {
  it("brings a student of one of the department's programmes every mandatory date, also of a group they stopped following", () => {
    expect(titles(ALL, interests(true))).toEqual(ALL.map((e) => e.title));
    expect(
      titles(
        [examRegistration, focusTalk],
        interests(true, [
          ["pruefungsamt", false],
          ["fachbereich", false],
        ]),
      ),
    ).toEqual([examRegistration.title, focusTalk.title]);
  });

  it("brings a student of a programme the app doesn't have the department's dates about no module only for a group they follow", () => {
    expect([...followedGroups(new Map(), false)]).toEqual(["universitaet"]);
    // The exam of a module stays for relevance to decide: it comes when the student takes the module (`isRelevantEvent`).
    expect(titles(ALL, interests(false))).toEqual([reEnrolment.title, moduleExam.title]);
    expect(
      titles(
        ALL,
        interests(false, [
          ["pruefungsamt", true],
          ["fachschaft", true],
        ]),
      ),
    ).toEqual([examRegistration.title, councilMeeting.title, reEnrolment.title, moduleExam.title]);
  });

  it("never fails open on unknown groups or ungrouped required dates without a module for students outside the department", () => {
    const unknownGroup = event({
      start: "2027-01-20",
      title: "Neue WiWi-Frist",
      groupId: "neue-wiwi-gruppe",
      topic: "required",
    });
    const ungroupedRequired = event({ start: "2027-01-21", title: "Frist ohne Gruppe", topic: "required" });
    const ubRequired = event({ start: "2026-10-14", title: "UB-Einführung", groupId: "ub", topic: "required" });
    const ownDate = event({ start: "2027-01-22", title: "Eigener Termin", source: "own" });
    const extra = [unknownGroup, ungroupedRequired, ubRequired, ownDate];
    expect(titles(extra, interests(false))).toEqual([ubRequired.title, ownDate.title]);
    expect(titles(extra, interests(false, [["neue-wiwi-gruppe", true]]))).toEqual([
      unknownGroup.title,
      ubRequired.title,
      ownDate.title,
    ]);
    // Offline / without groupDepartments, unknown groups fail closed even for WiWi (so another department's
    // group cannot leak before quellen.json loads); ungrouped central required dates still reach WiWi.
    expect(titles(extra, interests(true))).toEqual([ungroupedRequired.title, ubRequired.title, ownDate.title]);
    // Once quellen.json assigns the new group to WiWi, it reaches WiWi students automatically.
    const withNewWiwiGroup: Interests = {
      ...interests(true),
      groupDepartments: new Map([
        ["neue-wiwi-gruppe", "wiwi"],
        ["ub", null],
      ]),
    };
    expect(titles(extra, withNewWiwiGroup)).toEqual(extra.map((e) => e.title));
  });
});

describe("multi-department interests", () => {
  const GROUPS: readonly SourceGroupMeta[] = [
    { id: "universitaet", kind: "university" },
    { id: "fachbereich", kind: "department", department: "wiwi" },
    { id: "wiso-fakultaet", kind: "department", department: "wiwi" },
    { id: "pruefungsamt", kind: "university", department: "wiwi" },
    { id: "fachschaft", kind: "studentCouncil", department: "wiwi" },
    { id: "fachbereich-informatik", kind: "department", department: "informatik" },
    { id: "fachschaft-informatik", kind: "studentCouncil", department: "informatik" },
    { id: "pruefungsamt-informatik", kind: "university", department: "informatik" },
    { id: "acm-informatik", kind: "initiative", department: "informatik" },
    { id: "fachbereich-soziologie", kind: "department", department: "soziologie" },
  ];
  const groupDepartments = groupDepartmentsOf(GROUPS);

  const infoExamReg = event({
    start: "2026-12-10",
    title: "Prüfungsanmeldung Informatik WS 2026/27",
    category: "deadline",
    groupId: "pruefungsamt-informatik",
    topic: "required",
  });
  const infoHackathon = event({
    start: "2027-01-20",
    title: "Informatik Hackathon",
    groupId: "acm-informatik",
    topic: "initiatives",
  });
  const infoCouncil = event({
    start: "2027-01-12",
    title: "Fachschaftssitzung Informatik",
    groupId: "fachschaft-informatik",
    topic: "engagement",
  });
  const sozMandatory = event({
    start: "2027-01-14",
    title: "Studienberatung Pflichttermin Soziologie",
    groupId: "fachbereich-soziologie",
    topic: "required",
  });
  const MULTI = [examRegistration, reEnrolment, moduleExam, infoExamReg, infoHackathon, infoCouncil, sozMandatory];

  const multiInterests = (depts: readonly string[], choices: [string, boolean][] = []): Interests => {
    const departments = new Set(depts);
    return {
      followedGroups: followedGroups(new Map(choices), departments, GROUPS),
      hiddenTopics: new Set(),
      inDepartment: departments.has("wiwi"),
      departments,
      groupDepartments,
    };
  };

  it("follows Informatik defaults and scopes required dates to Informatik without leaking WiWi or Soziologie", () => {
    const inf = multiInterests(["informatik"]);
    expect([...inf.followedGroups].sort()).toEqual([
      "fachbereich-informatik",
      "fachschaft-informatik",
      "pruefungsamt-informatik",
      "universitaet",
    ]);
    expect(titles(MULTI, inf)).toEqual([reEnrolment.title, moduleExam.title, infoExamReg.title, infoCouncil.title]);

    // Required dates of the student's own department still come if they unfollow its examinations office.
    const unfollowed = multiInterests(["informatik"], [["pruefungsamt-informatik", false]]);
    expect(titles([infoExamReg, examRegistration], unfollowed)).toEqual([infoExamReg.title]);

    // Following another department's group explicitly brings its dates.
    const optedIn = multiInterests(
      ["informatik"],
      [
        ["pruefungsamt", true],
        ["acm-informatik", true],
      ],
    );
    expect(titles([examRegistration, infoHackathon], optedIn)).toEqual([examRegistration.title, infoHackathon.title]);
  });

  it("keeps WiWi defaults unchanged and does not leak Informatik required dates to a WiWi student", () => {
    const wiwi = multiInterests(["wiwi"]);
    // wiso-fakultaet stays opt-in as before.
    expect([...wiwi.followedGroups].sort()).toEqual(["fachbereich", "fachschaft", "pruefungsamt", "universitaet"]);
    expect(titles([examRegistration, reEnrolment, infoExamReg, sozMandatory], wiwi)).toEqual([
      examRegistration.title,
      reEnrolment.title,
    ]);
  });

  it("combines both departments for a composed degree (Soziologie + WiWi)", () => {
    const composed = multiInterests(["soziologie", "wiwi"]);
    expect([...composed.followedGroups].sort()).toEqual([
      "fachbereich",
      "fachbereich-soziologie",
      "fachschaft",
      "pruefungsamt",
      "universitaet",
    ]);
    expect(titles([examRegistration, sozMandatory, infoExamReg, reEnrolment], composed)).toEqual([
      examRegistration.title,
      sozMandatory.title,
      reEnrolment.title,
    ]);
  });

  it("reports whether source groups contain any group for the student's department(s)", () => {
    expect(hasDepartmentGroups(GROUPS, new Set(["informatik"]))).toBe(true);
    expect(hasDepartmentGroups(GROUPS, new Set(["soziologie", "wiwi"]))).toBe(true);
    expect(hasDepartmentGroups(GROUPS, new Set(["psychologie"]))).toBe(false);
    expect(hasDepartmentGroups(GROUPS, new Set())).toBe(false);
  });

  it("respects university-wide fachbereich: 'alle' on a legacy DEPARTMENT_GROUPS id like pruefungsamt", () => {
    const universalGroups: readonly SourceGroupMeta[] = [
      { id: "universitaet", kind: "university" },
      { id: "pruefungsamt", kind: "university" },
      { id: "fachbereich-informatik", kind: "department", department: "informatik" },
    ];
    const depts = new Set(["informatik"]);
    const map = groupDepartmentsOf(universalGroups);
    expect(map.get("pruefungsamt")).toBeNull();
    const followed = followedGroups(new Map(), depts, universalGroups);
    expect([...followed].sort()).toEqual(["fachbereich-informatik", "pruefungsamt", "universitaet"]);
    // Even if unfollowed, a university-wide required event on `pruefungsamt` reaches every student.
    const inf: Interests = {
      followedGroups: followedGroups(new Map([["pruefungsamt", false]]), depts, universalGroups),
      hiddenTopics: new Set(),
      inDepartment: false,
      departments: depts,
      groupDepartments: map,
    };
    expect(isFollowed(examRegistration, inf)).toBe(true);
  });

  it("fails closed on unknown or not-yet-loaded department groups and ungrouped required dates without a module", () => {
    const unknownRequired = event({
      start: "2027-01-22",
      title: "Pflichttermin Jura",
      groupId: "fachbereich-jura",
      topic: "required",
    });
    const ungroupedRequired = event({
      start: "2027-01-10",
      title: "Allgemeine Semesterfrist",
      topic: "required",
    });

    // With loaded quellen.json, unknown groupId does not auto-pass unless explicitly followed, and ungrouped
    // required dates without a module reach only CENTRAL_DEPARTMENT (never failing open outside it).
    const inf = multiInterests(["informatik"]);
    expect(isFollowed(unknownRequired, inf)).toBe(false);
    expect(isFollowed(ungroupedRequired, inf)).toBe(false);
    expect(isFollowed(ungroupedRequired, multiInterests(["wiwi"]))).toBe(true);
    expect(isFollowed(unknownRequired, multiInterests(["informatik"], [["fachbereich-jura", true]]))).toBe(true);

    // Offline / before quellen.json loads (no groupDepartments), unknown non-WiWi groupId also fails closed.
    const offlineWiwi = interests(true);
    const offlineOther = interests(false);
    expect(isFollowed(infoExamReg, offlineWiwi)).toBe(false);
    expect(isFollowed(infoExamReg, offlineOther)).toBe(false);
    expect(isFollowed(reEnrolment, offlineOther)).toBe(true);
    expect(isFollowed(ungroupedRequired, offlineWiwi)).toBe(true);
    expect(isFollowed(ungroupedRequired, offlineOther)).toBe(false);
  });
});
