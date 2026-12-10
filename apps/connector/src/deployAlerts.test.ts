/**
 * The deploy's step 5 stops on any alert line the Worker logged while the e2e ran (`deploy-phase3.sh`). It finds them by the
 * alert's name, so a name with a digit (`r2_…`) must be found whole, not cut at the digit or missed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const script = readFileSync(join(__dirname, "..", "scripts", "deploy-phase3.sh"), "utf8");

/** The names step 5's `node -e` reads from a log, with its own pattern as the script holds it. */
function namesIn(log: string): string[] {
  const line = script.split("\n").find((one) => one.startsWith("alerts=$(node -e"));
  const source = /matchAll\(\/(.+?)\/g\)/.exec(line ?? "")?.[1];
  if (source === undefined) throw new Error("step 5's pattern not found");
  // In single quotes the shell hands the pattern to `node -e` as written: `\\?` is an optional backslash there too.
  return [...log.matchAll(new RegExp(source, "g"))].map((match) => match[1] as string);
}

describe("the deploy's alert lines", () => {
  it("are found whole, digits included, in Workers' JSON and in its escaped form", () => {
    expect(namesIn('{"alert":"r2_reads_out"}')).toEqual(["r2_reads_out"]);
    expect(namesIn('{"message":"{\\"alert\\":\\"invite_unset\\"}"}')).toEqual(["invite_unset"]);
    expect(namesIn('{"alert":"d1_size_500mb"}')).toEqual(["d1_size_500mb"]);
  });
});
