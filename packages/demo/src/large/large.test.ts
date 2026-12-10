import { courseGroups, readCentralFile } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import courses from "../../data/central-v1/veranstaltungen.json";
import { demoDay } from "../dates";
import { childrenOf, type CourseNode, type FileNode, type FolderNode, type TreeNode } from "../ilias/tree";
import { iliasWorld } from "../ilias/world";
import { demoUserData } from "../student/userData";
import { crawl, demoSetup, MONDAY } from "../testing";
import { createDemoTransport } from "../transport";
import { demoVariantOf, LARGE_DEMO, NORMAL_DEMO } from "../variant";
import { demoOwnFiles } from "./ownFiles";

const day = demoDay(MONDAY);
const courseOf = (revision: 1 | 2, large = true, code = "S110") => iliasWorld(day, revision, large).courses.find((course) => course.moduleCode === code);

function walk(node: CourseNode | FolderNode): TreeNode[] {
  return childrenOf(node).flatMap((child) => (child.kind === "folder" ? [child, ...walk(child)] : [child]));
}
const filesOf = (course: CourseNode | undefined) => (course ? walk(course) : []).filter((node): node is FileNode => node.kind === "file");

describe("the real-size demo", () => {
  it("is the demo `saDemo=large` asks for, and no other demo has its course or own files", () => {
    expect(demoVariantOf("large")).toEqual(LARGE_DEMO);
    expect(courseOf(2, false)).toBeUndefined();
    expect(demoOwnFiles(NORMAL_DEMO)).toEqual([]);
    expect(demoOwnFiles(undefined)).toEqual([]);
    expect(demoUserData(MONDAY).moduleStates.find((state) => state.code === "S110")?.status).toBe("passed");
  });

  it("has a course of a real one's size: 79 files, 29 of them videos in a subfolder, 28 changed in the last two days", () => {
    const course = courseOf(2);
    const files = filesOf(course);
    expect(files).toHaveLength(79);
    expect(new Set(files.map((file) => file.ref)).size).toBe(79);
    expect(files.filter((file) => file.modified.days >= -2)).toHaveLength(28);
    const nodes = course ? walk(course) : [];
    const videos = nodes.find((node): node is FolderNode => node.kind === "folder" && node.title === "Videos zum Herunterladen");
    expect(videos?.children).toHaveLength(29);
    expect(videos?.children.every((node) => node.kind === "file" && node.file.extension === "mp4")).toBe(true);
    expect(nodes.filter((node) => node.kind === "folder" && /^Übungsblatt \d\d$/.test(node.title))).toHaveLength(7);
    expect(nodes.filter((node) => node.kind === "folder" && /^R Lab \d$/.test(node.title))).toHaveLength(5);
  });

  it("has five groups to join in an object group, a forum and an empty folder", () => {
    const course = courseOf(2);
    const groups = course?.blocks.find((block) => block.items.some((node) => node.kind === "folder" && node.type === "grp"));
    expect(groups?.itemGroup).toBeDefined();
    expect(groups?.items.map((node) => node.kind === "folder" && node.member)).toEqual([false, false, false, false, false]);
    const nodes = course ? walk(course) : [];
    expect(nodes.some((node) => node.kind === "object" && node.type === "frm")).toBe(true);
    expect(nodes.filter((node) => node.kind === "folder" && node.type === "fold" && node.children.length === 0)).toHaveLength(1);
  });

  it("drops a file and adds a folder with the second version: one gone from ILIAS beside its replacement, R Lab 5 new", () => {
    const [first, second] = [filesOf(courseOf(1)), filesOf(courseOf(2))];
    const gone = first.filter((file) => !second.some((other) => other.ref === file.ref));
    expect(gone.map((file) => file.title)).toEqual(["Explorative_Datenanalyse_Fragen"]);
    expect(second.some((file) => file.title === "ExplorativeDatenanalyseFragen")).toBe(true);
    const lab5 = (revision: 1 | 2) => (courseOf(revision) ? walk(courseOf(revision) as CourseNode) : []).some((node) => node.kind === "folder" && node.title === "R Lab 5");
    expect([lab5(1), lab5(2)]).toEqual([false, true]);
  });

  it("gives S100 a session for every lecture week, the window's six in the normal demo", () => {
    const sessions = (large: boolean) => (courseOf(2, large, "S100")?.blocks.flatMap((block) => block.items) ?? []).filter((node) => node.kind === "session");
    expect(sessions(false)).toHaveLength(6);
    expect(sessions(true)).toHaveLength(14);
  });

  it("is read by the real ILIAS client: every container ok, every file found", async () => {
    const found = await crawl(demoSetup(MONDAY, "demo", createDemoTransport({ clock: MONDAY, variant: LARGE_DEMO })));
    expect(found.containers.filter((container) => container.kind !== "ok")).toEqual([]);
    expect(found.files.filter((file) => file.path[0]?.startsWith("S110"))).toHaveLength(79);
  });

  it("has a student who takes S110 now, in tutorial group 5, with 60 own files in its folder", () => {
    const data = demoUserData(MONDAY, LARGE_DEMO);
    expect(data.moduleStates.find((state) => state.code === "S110")).toEqual({ code: "S110", status: "running", plannedSemester: "WS 2026/27" });
    const file = readCentralFile("veranstaltungen.json", courses, () => true);
    if (!file.ok) throw new Error(file.reason);
    const choices = new Map(data.groupChoices.map((choice) => [choice.course, choice.seriesId]));
    const s110 = courseGroups(file.data, { series: [], sessions: [] }, [], choices, "WS 2026/27").find((c) => c.key === "WS 2026/27|S110|tutorial");
    expect(s110?.offers).toHaveLength(7);
    expect(s110?.mine).toMatchObject({ seriesId: s110?.offers.find((offer) => offer.group === "5")?.seriesId, via: "choice" });
    const own = demoOwnFiles(LARGE_DEMO);
    expect(own).toHaveLength(60);
    expect(new Set(own.map((one) => `${one.folder}/${one.name}`)).size).toBe(60);
    expect(own.every((one) => one.moduleCode === "S110")).toBe(true);
  });
});
