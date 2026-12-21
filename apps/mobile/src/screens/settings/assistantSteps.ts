/**
 * The pages of the setup guide (`AssistantSheet.tsx`) and where each stands among them: the choice, the consent while the device
 * has no link, one page per step of the chosen assistant (`assistantGuide.ts`), then the code. A linked device goes from the
 * choice straight to the steps. The states between (linking, connections that ended unseen, every place taken, a failure) stand
 * where the first step would.
 */
import type { AssistantChoice } from "./assistantGuide";
import { ASSISTANT_CHOICES, GUIDES } from "./assistantGuide";
import { addressLine } from "./sourceText";

/** A page of the guide; `n` counts the assistant's steps from 1. */
export type GuidePage = { kind: "pick" } | { kind: "consent" } | { kind: "step"; n: number } | { kind: "code" };

/** How many steps an assistant has; before the choice, the most any has, so the count only shrinks once one is picked. */
function stepCount(choice: AssistantChoice | null): number {
  if (choice !== null) return GUIDES[choice].steps.length;
  return Math.max(...ASSISTANT_CHOICES.map((each) => GUIDES[each].steps.length));
}

/** "3 von 8": the page's place among the guide's pages, counted from 1. */
export function guidePosition(
  page: GuidePage,
  needsConsent: boolean,
  choice: AssistantChoice | null,
): { index: number; count: number } {
  const before = needsConsent ? 2 : 1;
  const steps = stepCount(choice);
  const count = before + steps + 1;
  switch (page.kind) {
    case "pick":
      return { index: 1, count };
    case "consent":
      return { index: 2, count };
    case "step":
      return { index: before + page.n, count };
    case "code":
      return { index: count, count };
  }
}

/** The title over a page: what the student does there. */
export function guideTitle(page: GuidePage, choice: AssistantChoice | null): string {
  switch (page.kind) {
    case "pick":
      return "Welchen Assistenten nutzt du?";
    case "consent":
      return "Was dein Assistent darf";
    case "step":
      return choice === null ? "" : (GUIDES[choice].steps[page.n - 1]?.title ?? "");
    case "code":
      return "Bestätige die Verbindung";
  }
}

/**
 * Formats a command for `TerminalShot.tsx`: interactive slash commands (such as Gemini CLI's `/mcp auth …`) render verbatim,
 * while shell commands get a `$ ` prompt prefix and break long URLs only at `addressLine` points.
 */
export function terminalCommandLine(command: string, url: string): string {
  return command.startsWith("/") ? command : `$ ${command.replace(url, addressLine(url))}`;
}

/**
 * Single-flight gate for renewing an expired pairing code (`AssistantSheet.tsx`): the server rejects a second request inside its
 * cooldown, and a second tap before React renders the busy state must neither start a second request nor advance to the code page
 * early. `run` returns true only when this call ran `work` and `work` reported success.
 */
export function createRenewalGate() {
  let active = false;
  return {
    busy: () => active,
    async run(work: () => Promise<boolean>): Promise<boolean> {
      if (active) return false;
      active = true;
      try {
        return await work();
      } finally {
        active = false;
      }
    },
  };
}
