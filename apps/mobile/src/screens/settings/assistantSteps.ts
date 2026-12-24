/**
 * The pages of the setup guide (`AssistantSheet.tsx`) and where each stands among them: the choice, the consent while the device
 * has no link, one page per step of the chosen assistant (`assistantGuide.ts`), then the code. A linked device goes from the
 * choice straight to the steps. The states between (linking, connections that ended unseen, every place taken, a failure) stand
 * where the step the student is at would.
 */
import { ASSISTANT_CHOICES, stepsOf } from "./assistantGuide";
import type { GuideStep } from "./assistantGuideTypes";
import { addressLine } from "./sourceText";
import type { DeviceWord } from "./storageText";

/** A page of the guide; `n` counts the assistant's steps from 1. */
export type GuidePage = { kind: "pick" } | { kind: "consent" } | { kind: "step"; n: number } | { kind: "code" };

/**
 * "3 von 8": the page's place among the guide's pages, counted from 1. `steps` are the chosen way's; before the choice (null) the
 * most any has, so the count only shrinks once one is picked.
 */
export function guidePosition(
  page: GuidePage,
  needsConsent: boolean,
  steps: readonly GuideStep[] | null,
): { index: number; count: number } {
  const before = needsConsent ? 2 : 1;
  const longest = Math.max(...ASSISTANT_CHOICES.map((choice) => stepsOf(choice, false).length));
  const count = before + (steps?.length ?? longest) + 1;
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
export function guideTitle(page: GuidePage, steps: readonly GuideStep[]): string {
  switch (page.kind) {
    case "pick":
      return "Welchen Assistenten nutzt du?";
    case "consent":
      return "Was dein Assistent darf";
    case "step":
      return steps[page.n - 1]?.title ?? "";
    case "code":
      return "Bestätige die Verbindung";
  }
}

/** The device the student holds, inside a sentence: "diesem iPhone", "diesem Gerät" for an Android phone or tablet. */
export const thisDevice = (device: DeviceWord): string => `diesem ${device === "Android" ? "Gerät" : device}`;

/** Whether the assistant's steps happen on another machine than the one the app runs on. */
export const needsComputer = (place: "here" | "computer", device: DeviceWord): boolean =>
  place === "computer" && device !== "PC";

/** Where a step happens: "Auf diesem iPhone, in Claude", "Am Computer, auf chatgpt.com". */
export const placeLine = (place: "here" | "computer", where: string, device: DeviceWord): string =>
  `${needsComputer(place, device) ? "Am Computer" : `Auf ${thisDevice(device)}`}, ${where}`;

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
