/**
 * The consent names everything the app sends: each field of the snapshot and of the documents' text is listed under the row and
 * the words that name it. A field the types gain fails the typecheck here until words cover it, one a linked device sends beyond
 * the types fails the test, and so do words that leave their row. `consentCalls.test.ts` holds what each call to the server takes.
 */
import { AGENT_LADDER } from "@studium-autopilot/core";
import { demoBoards } from "@studium-autopilot/demo";
import { afterEach, describe, expect, it, vi } from "vitest";
import { agentSnapshotOf } from "../../services/connector/agentInput";
import { closeStores, DEMO_REFRESH_TEST_MS, linked, NOON } from "../../state/testing/connectorStore";
import { CONSENT_GROUPS } from "./consentText";
import { ABOUT_NOBODY, NAMED } from "./testing/consentNames";
import { WHOLE_FIELDS, type SentField } from "./testing/sentFields";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const fixedNoon = { now: () => NOON };

type Values<T> = T[keyof T];
type FieldsNamed<T> = T extends readonly (infer Field)[] ? Field : never;
type Listed =
  | FieldsNamed<Values<{ [Row in keyof typeof NAMED]: Values<(typeof NAMED)[Row]> }>>
  | (typeof ABOUT_NOBODY)[number];
/** Compiles only while every field the app sends is listed; else the error names the ones that aren't. */
const unlisted: [Exclude<SentField, Listed>] extends [never] ? "none" : Exclude<SentField, Listed> = "none";

/** The fields a value carries, as `FieldsOf` names them; a null or an empty list carries none. */
function fieldsIn(value: unknown, path = ""): string[] {
  const plain = (item: unknown): boolean =>
    typeof item !== "object" || (Array.isArray(item) && item.every((page) => typeof page === "number"));
  if (WHOLE_FIELDS.has(path)) return [path];
  if (value === null || value === undefined) return [];
  if (Array.isArray(value))
    return value.length === 0 ? [] : value.every(plain) ? [path] : value.flatMap((item) => fieldsIn(item, path));
  if (typeof value !== "object") return [path];
  return Object.entries(value).flatMap(([key, item]) => fieldsIn(item, path ? `${path}.${key}` : key));
}

describe("the fields the assistant gets", () => {
  it("stand in the full text of the row they are listed under, and every reading row has some", () => {
    const rows = CONSENT_GROUPS.flatMap((group) => group.rows);
    for (const [title, words] of Object.entries(NAMED)) {
      const text = rows.find((row) => row.title === title)?.text.join(" ") ?? "";
      for (const word of Object.keys(words)) expect(text, `${title}: ${word}`).toContain(word);
    }
    const reads = CONSENT_GROUPS.find((group) => group.label === "Was er liest")?.rows ?? [];
    expect(reads.filter((row) => !(row.title in NAMED)).map((row) => row.title)).toEqual([]);
  });

  it("lists every field the app sends, by type and as a linked device builds them", async () => {
    expect(unlisted).toBe("none");
    const listed = new Set<string>([
      ...Object.values(NAMED).flatMap((words) => Object.values(words).flat()),
      ...ABOUT_NOBODY,
    ]);
    const boards = demoBoards(fixedNoon, ["gym", "thesis"]);
    const snapshot = { ...(await linked()).store.getSnapshot(), boards };
    const sent = new Set(
      fieldsIn(agentSnapshotOf(snapshot, { stats: true, ids: true, ahead: true }, AGENT_LADDER[0], true)),
    );
    expect([...sent].filter((field) => !listed.has(field))).toEqual([]);
    expect([...sent]).toEqual(
      expect.arrayContaining(["modules.semester", "progress.grade.target", "cards.decks.id", "boards.latest.values"]),
    );
  });
});
