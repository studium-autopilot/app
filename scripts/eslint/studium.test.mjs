import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);

/** The rules read types, so the code is linted as the text of an app file the project knows (its content replaced). */
async function findings(code, file = "apps/mobile/src/ui/words.ts") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId?.startsWith("studium/")).map((m) => `${m.line} ${m.ruleId}`);
}
const tsx = (code) => findings(code, "apps/mobile/src/ui/DenseRow.tsx");

describe("studium/counted-noun", () => {
  it("fails on the past mistakes: a day's label said \"1 Termine\" (dd7d6954), a folder \"2 neue Fassung\"", async () => {
    expect(await findings("export const dayLabel = (events: string[]) => `Di 27., ${events.length} Termine`;")).toEqual(["1 studium/counted-noun"]);
    expect(await findings("export const pill = (n: number) => `${n} neue Fassung`;")).toEqual(["1 studium/counted-noun"]);
  });

  it("fails on a number before a noun in text, a sum, JSX, and on a plural picked by comparing with 1", async () => {
    expect(await findings("export const a = (n: number) => n + \" Termine\";")).toEqual(["1 studium/counted-noun"]);
    expect(await findings("export const b = (n: number) => (n === 1 ? \"1 Tag\" : `${n} Tage`);")).toEqual(["1 studium/counted-noun", "1 studium/counted-noun"]);
    expect(await findings("export const c = (n: number) => (n > 1 ? \"neue Termine\" : \"neuer Termin\");")).toEqual(["1 studium/counted-noun"]);
    expect(await tsx("export const D = ({ n }: { n: number }) => <>{n} Gerichte</>;")).toEqual(["1 studium/counted-noun"]);
  });

  it("passes units, nouns the same in the plural, words that aren't nouns, non-numbers and count()", async () => {
    const ok = [
      "export const a = (n: number) => [`${n} ECTS`, `${n} Min.`, `${n} Sem.`];",
      "export const b = (n: number) => `${n} Kapitel, ${n} Unterkapitel, ${n} Semester`;",
      "export const c = (n: number) => `${n} neu`;",
      "export const d = (title: string) => `${title} Folien`;",
      "export const e = (side: number) => (side === 1 ? \"Rückseite → Vorderseite\" : \"Vorderseite → Rückseite\");",
      "import { count } from \"./format\";\nexport const f = (n: number) => count(n, \"Termin\", \"Termine\");",
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });
});

describe("studium/meta-line", () => {
  it("fails on the past mistake: Üben's separator before a count that wasn't there (dd63778e)", async () => {
    expect(await tsx("export const P = ({ practice, done }: { practice: boolean; done: string }) => <>{practice ? \"Üben · \" : \"\"}{done}</>;")).toEqual(["1 studium/meta-line"]);
  });

  it("fails on every hand-built join: join(\" · \"), a template, a sum, JSX text between expressions", async () => {
    expect(await findings("export const a = (x: string, y: string) => [x, y].filter(Boolean).join(\" · \");")).toEqual(["1 studium/meta-line"]);
    expect(await findings("export const b = (x: string, y: string) => `${x} · ${y}`;")).toEqual(["1 studium/meta-line"]);
    expect(await findings("export const c = (x: string, y: string) => x + \" · \" + y;")).toEqual(["1 studium/meta-line"]);
    expect(await tsx("export const D = ({ x, y }: { x: string; y: string }) => <>{x} · {y}</>;")).toEqual(["1 studium/meta-line"]);
  });

  it("passes a fixed text and joinParts", async () => {
    expect(await findings("export const a = \"WS · SS\";")).toEqual([]);
    expect(await findings("import { joinParts } from \"./format\";\nexport const b = (x: string, y: string | null) => joinParts(x, y);")).toEqual([]);
  });
});

describe("studium/no-disable-max-lines", () => {
  const rule = "studium/no-disable-max-lines";

  it("fails on every comment that names max-lines: disable, disable-line, disable-next-line, a config comment, in a list, with a reason", async () => {
    const bad = [
      "/* eslint-disable max-lines */\nexport const a = 1;",
      "/*eslint-disable max-lines*/\nexport const a = 1;",
      "export const a = 1; // eslint-disable-line max-lines",
      "// eslint-disable-next-line max-lines -- too long\nexport const a = 1;",
      "/* eslint-disable no-console, max-lines -- one file */\nexport const a = 1;",
      "/* eslint max-lines: 0 */\nexport const a = 1;",
      "/* eslint max-lines: [\"error\", { max: 900 }] */\nexport const a = 1;",
      "/* eslint \"max-lines\": \"off\" */\nexport const a = 1;",
    ];
    for (const code of bad) expect(await findings(code), code).toEqual([`1 ${rule}`]);
  });

  it("fails on a bare disable, which switches off max-lines with everything else", async () => {
    expect(await findings("/* eslint-disable */\nexport const a = 1;")).toEqual([`1 ${rule}`]);
    expect(await findings("export const a = 1; // eslint-disable-line")).toEqual([`1 ${rule}`]);
    expect(await findings("// eslint-disable-next-line -- reason only\nexport const a = 1;")).toEqual([`1 ${rule}`]);
  });

  it("fails on a comment that switches this rule off, which would hide the next comment", async () => {
    expect(await findings("/* eslint-disable studium/no-disable-max-lines */\n/* eslint-disable max-lines */\nexport const a = 1;")).toContain(`1 ${rule}`);
    expect(await findings("// eslint-disable-next-line studium/no-disable-max-lines\n// eslint-disable max-lines\nexport const a = 1;")).toContain(`1 ${rule}`);
  });

  it("still fails a file over 300 lines whose first line disables max-lines", async () => {
    const [result] = await eslint.lintText(`/* eslint-disable max-lines */\n${"export const a = 1;\n".repeat(400)}`, { filePath: "apps/mobile/src/ui/words.ts" });
    expect(result.errorCount).toBeGreaterThan(0);
    expect(result.messages.map((m) => m.ruleId)).toContain(rule);
  });

  it("passes disables of other rules, a reason that mentions max-lines, enable comments and plain comments", async () => {
    const ok = [
      "// eslint-disable-next-line no-console -- not max-lines\nexport const a = 1;",
      "/* eslint-disable no-console, no-alert */\nexport const a = 1;",
      "/* eslint-enable max-lines */\nexport const a = 1;",
      "// the max-lines rule counts code\nexport const a = 1;",
      "export const a = \"/* eslint-disable max-lines */\";",
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });
});
