/** The sign-in pages' script: the CSP's hash is its own, and it carries nothing of a request. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PAGE_SCRIPT, PAGE_SCRIPT_HASH } from "./pageScript";

describe("sign-in page script", () => {
  it("is allowed by its own hash and nothing else", () => {
    expect(PAGE_SCRIPT_HASH).toBe(`sha256-${createHash("sha256").update(PAGE_SCRIPT, "utf8").digest("base64")}`);
  });

  it("is plain text a page can carry inline", () => {
    expect(PAGE_SCRIPT).not.toMatch(/<\/?script|<!--/i);
  });
});
