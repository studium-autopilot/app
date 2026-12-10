/**
 * The pages of the setup guide (`AssistantSheet.tsx`) and where each stands among them. A device not linked yet agrees first;
 * a linked one goes from the choice straight to a fresh code. The states between (linking, connections that ended unseen, every
 * place taken, a failure) stand where the next page would.
 */
import type { AssistantChoice } from "./assistantGuide";
import { GUIDES } from "./assistantGuide";

export type GuidePage = "pick" | "consent" | "add" | "code";

/** The guide's pages in order: the consent only while the device has no link. */
export function guidePages(needsConsent: boolean): readonly GuidePage[] {
  return needsConsent ? ["pick", "consent", "add", "code"] : ["pick", "add", "code"];
}

/** "2 von 4": the page's place among the guide's pages, counted from 1. */
export function guidePosition(pages: readonly GuidePage[], page: GuidePage): { index: number; count: number } {
  return { index: pages.indexOf(page) + 1, count: pages.length };
}

/** The title over a page; the choice names the assistant where it goes. */
export function guideTitle(page: GuidePage, choice: AssistantChoice | null): string {
  switch (page) {
    case "pick":
      return "Welchen Assistenten nutzt du?";
    case "consent":
      return "Was dein Assistent darf";
    case "add":
      return choice === null || choice === "other" ? "In deinem Assistenten hinzufügen" : `In ${GUIDES[choice].name} hinzufügen`;
    case "code":
      return "Code eingeben";
  }
}
