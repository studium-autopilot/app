/**
 * What the status cron keeps of Google's attestation status list, and what it reads in the root file: only the serials, refusing a
 * body too short to be the list; and whether Google's roots are still the pinned ones (`fixtures/android/roots.json` is Google's
 * file as its own repository keeps it, the same as `/attestation/root` answered on 04.12.2026).
 */
import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import rootsText from "./fixtures/android/roots.json?raw";
import { rootsDiffer } from "./googleRoots";
import { compactStatus, MIN_STATUS_ENTRIES, revokedSet, STATUS_OFF_MS, statusUsable } from "./revocation";
import { androidAuthority } from "./testing";

const listOf = (count: number, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    entries: {
      ...Object.fromEntries(
        Array.from({ length: count }, (_, i) => [
          `${(i + 1).toString(16)}`,
          { status: "REVOKED", reason: "KEY_COMPROMISE" },
        ]),
      ),
      ...extra,
    },
  });

describe("the status list", () => {
  it("keeps the revoked and suspended serials, sorted, one per line", () => {
    const compact = compactStatus(
      listOf(MIN_STATUS_ENTRIES, {
        ff01: { status: "SUSPENDED" },
        ff02: { status: "OK" },
        "00ab": { status: "REVOKED" },
        AB: { status: "REVOKED" },
      }),
    );
    const serials = compact?.split("\n") ?? [];
    expect(serials).toHaveLength(MIN_STATUS_ENTRIES + 2);
    expect(serials).toEqual([...serials].sort());
    const revoked = revokedSet(compact ?? "");
    // A whole line only, the first and the last included; never a part of one.
    expect(["ff01", "ff0", "f01", serials[0], serials.at(-1)].map((serial) => revoked.has(serial ?? ""))).toEqual([
      true,
      false,
      false,
      true,
      true,
    ]);
    expect(revoked.has("ab")).toBe(true);
    for (const left of ["ff02", "00ab", "AB"]) expect(serials).not.toContain(left);
  });

  it("keeps a serial written in capitals or with leading zeros as the certificate reader writes it, once", () => {
    const compact = compactStatus(
      listOf(MIN_STATUS_ENTRIES, {
        "00AB": { status: "REVOKED" },
        ab: { status: "SUSPENDED" },
        "000": { status: "REVOKED" },
        x1: { status: "REVOKED" },
      }),
    );
    const serials = compact?.split("\n") ?? [];
    expect(serials.filter((serial) => serial === "ab")).toHaveLength(1);
    expect(serials).toContain("0");
    expect(serials).not.toContain("x1");
    expect(serials).toHaveLength(MIN_STATUS_ENTRIES + 2);
  });

  it("refuses a list under 100 entries and a body that isn't the list", () => {
    expect(compactStatus(listOf(MIN_STATUS_ENTRIES - 1))).toBeNull();
    for (const body of ["", "{", "null", "[]", '{"entries": []}', '{"entries": "x"}', "<html>"])
      expect(compactStatus(body)).toBeNull();
  });

  it("is usable for 14 days after its last successful check", () => {
    const at = Date.UTC(2026, 11, 5);
    expect(statusUsable({ revoked: new Set(), checkedAt: at }, at + STATUS_OFF_MS)).toBe(true);
    expect(statusUsable({ revoked: new Set(), checkedAt: at }, at + STATUS_OFF_MS + 1)).toBe(false);
    expect(statusUsable(null, at)).toBe(false);
  });
});

describe("Google's root file", () => {
  const platform = nodePlatform();

  it("names the pinned keys today", async () => {
    expect(await rootsDiffer(platform, rootsText)).toBe(false);
  });

  it("differs with a root added or one gone, and isn't read from what isn't the file", async () => {
    const pems = JSON.parse(rootsText) as string[];
    const ca = await androidAuthority(Date.UTC(2026, 11, 5));
    const pem = `-----BEGIN CERTIFICATE-----\n${btoa(String.fromCharCode(...ca.above[2]!))}\n-----END CERTIFICATE-----`;
    expect(await rootsDiffer(platform, JSON.stringify([...pems, pem]))).toBe(true);
    expect(await rootsDiffer(platform, JSON.stringify(pems.slice(1)))).toBe(true);
    for (const body of ["", "{}", "[]", "[1]", '["no pem"]', "<html>"])
      expect(await rootsDiffer(platform, body), body).toBeNull();
  });
});
