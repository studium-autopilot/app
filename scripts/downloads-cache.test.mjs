import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ascConfig } from "./asc-api.mjs";
import { errorDetail, readDays, writeDays } from "./downloads-cache.mjs";

const folders = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));
const scratch = () => {
  const folder = mkdtempSync(join(tmpdir(), "sa-downloads-"));
  folders.push(folder);
  return folder;
};

describe("the known days", () => {
  // A cache cut short by a crash (it was written in place) made every later run throw on JSON.parse.
  it("start fresh, with a warning, when the file can't be read", () => {
    const file = join(scratch(), "days.json");
    writeFileSync(file, '{"2026-11-11": {"new": 1');
    const warned = [];
    expect(readDays(file, (m) => warned.push(m))).toEqual({});
    expect(warned).toEqual([expect.stringContaining("asking Apple for every day again")]);
    expect(readDays(join(scratch(), "none.json"))).toEqual({});
  });

  it("are written whole through a name of their own, nothing left beside them", () => {
    const folder = scratch();
    const file = join(folder, "asc", "days.json");
    writeDays(file, { "2026-11-11": { new: 1, redownload: 0, update: 0 } });
    writeDays(file, { "2026-11-12": { new: 2, redownload: 0, update: 0 } });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ "2026-11-12": { new: 2, redownload: 0, update: 0 } });
    expect(readdirSync(join(folder, "asc"))).toEqual(["days.json"]);
  });
});

describe("Apple's error bodies", () => {
  // A 404 whose body wasn't JSON (a proxy's page) threw inside the error path and hid the status.
  it("give their first detail, or nothing when they aren't JSON", () => {
    expect(errorDetail('{"errors":[{"detail":"There were no sales for the date specified."}]}')).toBe("There were no sales for the date specified.");
    expect(errorDetail("<html>Not Found</html>")).toBe("");
    expect(errorDetail('{"errors":[]}')).toBe("");
  });
});

describe("the account's IDs", () => {
  // The issuer, key IDs and vendor number were written into tracked source.
  it("come from config.json beside the keys, each overridden by the environment", () => {
    const home = scratch();
    mkdirSync(join(home, ".studium-autopilot", "asc"), { recursive: true });
    const stored = { issuerId: "issuer-file", keyIds: { agent: "AGENTFILE", sales: "SALESFILE" }, vendorNumber: "111" };
    writeFileSync(join(home, ".studium-autopilot", "asc", "config.json"), JSON.stringify(stored));
    expect(ascConfig({ env: {}, home })).toEqual(stored);
    expect(ascConfig({ env: { ASC_SALES_KEY_ID: "SALESENV", ASC_VENDOR_NUMBER: "222" }, home })).toEqual({
      ...stored,
      keyIds: { agent: "AGENTFILE", sales: "SALESENV" },
      vendorNumber: "222",
    });
  });

  it("name what is missing and where it goes", () => {
    const home = scratch();
    expect(() => ascConfig({ env: { ASC_ISSUER_ID: "x" }, home })).toThrow(/no keyIds\.agent \(ASC_AGENT_KEY_ID\), keyIds\.sales \(ASC_SALES_KEY_ID\) in .*config\.json/);
    expect(ascConfig({ env: { ASC_ISSUER_ID: "x", ASC_AGENT_KEY_ID: "A", ASC_SALES_KEY_ID: "S" }, home }).vendorNumber).toBeUndefined();
  });

  it("are no longer written into the tracked scripts", () => {
    const sources = ["asc-api.mjs", "downloads.mjs"].map((name) => readFileSync(new URL(name, import.meta.url), "utf8")).join("\n");
    expect(sources).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    expect(sources).not.toMatch(/"(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}"/); // a key id; the app's public ID is digits only
    expect(sources).not.toMatch(/VENDOR = "[0-9]+"/);
  });
});
