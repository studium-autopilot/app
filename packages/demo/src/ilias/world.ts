/** The demo student's ILIAS for one moment: the courses, the memberships and a ref-id index over every object. */
import { shortSemester, type DemoDay } from "../dates";
import type { DocumentRevision } from "../documents/files";
import { b180Course, b180Tutorial, s100Course, s100Tutorial } from "./coursesBasics";
import { largeCourse } from "../large/course";
import { advisoryCourse, b290Course, b290Tutorial, e210Course, e230Course, s220Course } from "./coursesAdvanced";
import { childrenOf, type CourseNode, type FolderNode, type TreeNode } from "./tree";

export type Located =
  | { kind: "course"; node: CourseNode }
  | { kind: "node"; node: TreeNode; course: CourseNode; parent: CourseNode | FolderNode | TreeNode };

export interface IliasWorld {
  courses: CourseNode[];
  /** Groups listed in "Meine Kurse und Gruppen" (flat, without their course). */
  groups: FolderNode[];
  find(ref: number): Located | null;
  /** Every exercise with a deadline, with its course. */
  exercises(): { node: Extract<TreeNode, { kind: "object" }>; course: CourseNode }[];
}

/** `large`: the real-size demo, with S100's sessions of the whole semester and the S110 course. */
export function iliasWorld(day: DemoDay, revision: DocumentRevision, large = false): IliasWorld {
  const semester = shortSemester(day.winter);
  const courses = [
    s100Course(day, semester, revision, large),
    ...(large ? [largeCourse(day, semester, revision)] : []),
    b180Course(day, semester, revision),
    e210Course(semester),
    e230Course(semester),
    s220Course(semester),
    b290Course(day, semester),
    advisoryCourse(),
  ];
  const index = new Map<number, Located>();
  const walk = (course: CourseNode, parent: CourseNode | FolderNode | TreeNode, nodes: readonly TreeNode[]) => {
    for (const node of nodes) {
      if (!index.has(node.ref)) index.set(node.ref, { kind: "node", node, course, parent });
      if (node.kind === "folder" || node.kind === "session") walk(course, node, node.children);
    }
  };
  for (const course of courses) {
    index.set(course.ref, { kind: "course", node: course });
    walk(course, course, childrenOf(course));
  }
  return {
    courses,
    groups: [s100Tutorial(), b180Tutorial(), b290Tutorial()],
    find: (ref) => index.get(ref) ?? null,
    exercises: () =>
      [...index.values()].flatMap((entry) =>
        entry.kind === "node" && entry.node.kind === "object" && entry.node.type === "exc"
          ? [{ node: entry.node, course: entry.course }]
          : [],
      ),
  };
}
