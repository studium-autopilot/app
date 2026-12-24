/** What a guide of "KI-Assistent verbinden" is made of: content only, drawn by `AssistantGuideViews.tsx` and `GuideHelp.tsx`. */
import type { Shot } from "./assistantShots";

/** The assistants the guide knows; `other` is any MCP client with OAuth (an IDE, …). */
export type AssistantChoice =
  | "claude"
  | "chatgpt"
  | "gemini"
  | "claudeCode"
  | "codex"
  | "antigravity"
  | "geminiCli"
  | "other";

/** A value the student copies on a step's page: the connector's name or its address. */
export interface CopyValue {
  label: string;
  value: string | { kind: "url" };
}

/** Something that goes wrong at a step, as the student would say it, and what to do about it. */
export interface GuideTrouble {
  question: string;
  answer: string;
  /** What the answer offers to do: go the way by hand, or send the step's page to a computer. */
  action?: "byHand" | "send";
}

/** One page of the guide: one thing to do, said as where the student is, what they see there and what they tap. */
export interface GuideStep {
  title: string;
  /** The place the step happens at, after "Auf diesem iPhone" or "Am Computer": "in Claude". */
  where?: string;
  /** Short paragraphs shown in order, each kept brief so the page scans cleanly. */
  lines: readonly string[];
  /** The screen the step acts on, its place to tap marked. */
  shot?: Shot;
  /** What the student sees once it worked. */
  after?: string;
  /** Values to copy into the assistant, each with its own Kopieren. */
  copy?: readonly CopyValue[];
  /** A command for the terminal, drawn in a terminal window with its own Kopieren. */
  command?: (url: string) => string;
  /** The exact page the step happens on; the tap that opens it copies the connector's address too. */
  open?: { label: string; page: (url: string) => string };
  /** A second way, for a case only some students have (a computer without a browser). */
  aside?: { label: string; text: string };
  troubles?: readonly GuideTrouble[];
}

export interface AssistantGuide {
  name: string;
  /** What it needs, under its name in the choice: a plan, a country, a terminal. */
  needs: string;
  /** Where it can be set up: on the device the app runs on, or only in a computer's browser. */
  place: "here" | "computer";
  /** The host its connections come from, where the server names one: the choice marks it as connected. */
  host?: string;
  steps: readonly GuideStep[];
  /** The way without the link that fills the form in. */
  byHand?: readonly GuideStep[];
  /** Known CIMD client (`KNOWN_CLIENTS`): the sign-in page may offer "In der App bestätigen" in addition to the code. DCR clients keep the code only. */
  approvable: boolean;
  /** How the student switches the connector on in a chat, once it is connected. */
  inChat: string;
  /** The vendor's own guide, for when its menus moved. */
  help: { label: string; url: string } | null;
}
