/** What the approval sheet (`ApprovalSheet.tsx`) shows from "Zustimmen und verbinden" until this device is linked, or why it isn't. */
import type { CodeOutcome } from "../../services/connector/link";
import { failureText } from "./assistantText";

export type LinkingStep = { kind: "consent"; failed: string | null; linking: boolean } | { kind: "working" };

/**
 * Links this device; true once it is linked. The consent stays on screen meanwhile, its button busy: it is longer than the sheet, so
 * taking it away would put the student back at its top, with a failure's reason out of sight above the button at its end. Linked, it
 * goes at once, so that the question after it starts at the top, with who asks.
 */
export async function linkFromConsent(
  connect: () => Promise<CodeOutcome>,
  show: (step: LinkingStep) => void,
): Promise<boolean> {
  show({ kind: "consent", failed: null, linking: true });
  const outcome = await connect();
  if (outcome.kind === "failed") {
    show({ kind: "consent", failed: failureText(outcome.reason, outcome.retryAfter), linking: false });
    return false;
  }
  show({ kind: "working" });
  return true;
}
