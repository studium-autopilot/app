import { expect, it } from "vitest";
import type { CodeOutcome } from "../../services/connector/link";
import { linkFromConsent, type LinkingStep } from "./approvalLink";
import { failureText } from "./assistantText";

/** The steps shown until the link is there or failed, and what came back. */
async function linking(outcome: CodeOutcome) {
  const steps: LinkingStep[] = [];
  const linked = await linkFromConsent(
    async () => outcome,
    (step) => void steps.push(step),
  );
  return { steps, linked };
}

it("keeps the consent on screen while it links, so the reason of a failure shows where the student tapped", async () => {
  const { steps, linked } = await linking({ kind: "failed", reason: "gate-off", retryAfter: null });
  expect(linked).toBe(false);
  expect(steps).toEqual([
    { kind: "consent", failed: null, linking: true },
    { kind: "consent", failed: failureText("gate-off", null), linking: false },
  ]);
});

it("takes the consent away once linked, so the question after it starts at its top", async () => {
  const code = { code: "ABCD-EFGH", expiresAt: 0 };
  const { steps, linked } = await linking({ kind: "code", code, connectorUrl: "https://connector.example/mcp" });
  expect(linked).toBe(true);
  expect(steps).toEqual([{ kind: "consent", failed: null, linking: true }, { kind: "working" }]);
});
