import { describe, expect, it } from "vitest";
import { failureText } from "../../screens/settings/assistantText";
import { linkFailureOf, type LinkFailure } from "./linkFailure";

const refused = (status: number, error: string, retryAfter: number | null = null) => ({ kind: "refused" as const, status, error, retryAfter });

/** Each refusal the link's routes give (docs/connector.md › App Attest, › Linking without an attestation, › Limits), as its reason. */
const CAUSES: [string, ReturnType<typeof refused> | { kind: "offline" } | { kind: "gone" } | { kind: "limited"; retryAfter: number }, LinkFailure][] = [
  ["App Attest switched off (403 app_attest_off)", refused(403, "app_attest_off"), "gate-off"],
  ["the open gate switched off (403 open_off)", refused(403, "open_off"), "gate-off"],
  ["the attestation or proof of work refused (403 device_not_verified)", refused(403, "device_not_verified"), "not-verified"],
  ["the challenge run out (403 challenge_expired)", refused(403, "challenge_expired"), "expired"],
  ["the challenge used before (409 challenge_used)", refused(409, "challenge_used"), "used"],
  ["no room for new links (503 connector_full)", refused(503, "connector_full", 86_400), "full"],
  ["the day's links used (503 links_today)", refused(503, "links_today", 3_600), "today"],
  ["the day's links without an attestation used (503 open_links_today)", refused(503, "open_links_today", 3_600), "open-today"],
  ["a refusal the app doesn't know (400 invalid_request)", refused(400, "invalid_request"), "refused"],
  ["another error of the server or the edge (502)", refused(502, "unknown"), "offline"],
  ["no answer", { kind: "offline" }, "offline"],
  ["the link deleted meanwhile", { kind: "gone" }, "gone"],
];

describe("a link that gave no code names its cause", () => {
  it("reads each refusal by the error the server names", () => {
    for (const [cause, call, reason] of CAUSES) expect(linkFailureOf(call).reason, cause).toBe(reason);
    expect(linkFailureOf(refused(503, "links_today", 3_600)).retryAfter).toBe(3_600);
    expect(linkFailureOf({ kind: "limited", retryAfter: 30 })).toEqual({ kind: "failed", reason: "limited", retryAfter: 30 });
    expect(linkFailureOf(refused(403, "constructor")).reason).toBe("refused");
  });

  it("no two reasons on one sentence, and only App Attest's names Apple", () => {
    // Typed as a record, so a reason added to LinkFailure fails the typecheck until it is listed here.
    const reasons: Record<LinkFailure, true> = {
      unsupported: true, offline: true, apple: true, "other-attest": true, work: true, "gate-off": true, "not-verified": true, expired: true, used: true, full: true, today: true,
      "open-today": true, refused: true, limited: true, gone: true, broken: true,
    };
    const all = Object.keys(reasons) as LinkFailure[];
    const sentences = all.map((reason) => failureText(reason, null));
    expect(new Set(sentences).size).toBe(all.length);
    for (const reason of all) expect(/Apple|iPhone|iPad/.test(failureText(reason, null)), reason).toBe(reason === "apple");
  });
});
