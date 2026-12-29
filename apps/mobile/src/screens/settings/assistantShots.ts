/**
 * The schematic screenshots drawn by `GuideShot.tsx` for the setup guide (`assistantGuide.ts`): form dialogs (`kind: "form"`)
 * and menu/navigation views (`kind: "menu"`), so every UI step of Claude, ChatGPT, Gemini and generic MCP apps shows where to
 * tap without bundling static bitmaps that break in dark mode or at large text sizes.
 */
import type { SFSymbol } from "expo-symbols";
import type { AssistantChoice } from "./assistantGuide";

/** The name the connector gets in the assistant; the sign-in page names the app the same way. */
export const CONNECTOR_NAME = "Studium Autopilot";

/** A field of a drawn form dialog: its label and what goes in it; `step` is the step (from 1) whose page marks it. */
export interface ShotField {
  label: string;
  /** `url` stands for the connector's address, filled in where the picture is drawn. */
  value: string | { kind: "url" };
  step?: number;
}

/** A picture of one form dialog: the address bar's host, the dialog's title, its fields and its one button. */
export interface FormShot {
  kind: "form";
  host: string;
  title: string;
  fields: readonly ShotField[];
  /** A box ticked in the dialog, above the button (ChatGPT's risk notice). */
  check?: { label: string; step?: number };
  button: { label: string; step?: number };
}

/** One item in a drawn menu list or dropdown popover. */
export interface MenuShotItem {
  label: string;
  icon?: SFSymbol;
  chevron?: boolean;
  marked?: boolean;
}

/** A picture of a settings list, header action (`+`) or dropdown menu where the student opens or creates a connector. */
export interface MenuShot {
  kind: "menu";
  host: string;
  title: string;
  /** Optional right-side header button (e.g. `+` in Claude's Connectors sheet). */
  headerAction?: { label: string; marked?: boolean };
  /** Optional dropdown menu shown directly below the header action. */
  popover?: readonly MenuShotItem[];
  /** List rows shown in the view (muted behind a popover, or carrying the target row). */
  rows: readonly MenuShotItem[];
}

export type Shot = FormShot | MenuShot;

interface GuideShots {
  /** Shared form dialog, drawn on every step index (`n` from 1) that it marks. */
  form?: FormShot;
  /** Step-specific menu/navigation mockups, keyed by 1-based step index. */
  menus?: Readonly<Partial<Record<number, MenuShot>>>;
}

const SHOTS: Readonly<Partial<Record<AssistantChoice, GuideShots>>> = {
  claude: {
    menus: {
      2: {
        kind: "menu",
        host: "claude.ai",
        title: "Einstellungen",
        rows: [
          { label: "Darstellung", chevron: true },
          { label: "Fähigkeiten", chevron: true },
          { label: "Connectoren", icon: "square.grid.2x2", chevron: true, marked: true },
        ],
      },
      3: {
        kind: "menu",
        host: "claude.ai",
        title: "Connectoren",
        headerAction: { label: "+", marked: true },
        popover: [
          { label: "Connectoren durchsuchen" },
          { label: "Benutzerdefinierten Connector hinzufügen", icon: "square.grid.2x2", marked: true },
        ],
        rows: [{ label: "Kalender", chevron: true }],
      },
    },
    form: {
      kind: "form",
      host: "claude.ai",
      title: "Benutzerdefinierten Connector hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 4 },
        { label: "URL des Remote-MCP-Servers", value: { kind: "url" }, step: 4 },
      ],
      button: { label: "Hinzufügen", step: 5 },
    },
  },
  chatgpt: {
    menus: {
      2: {
        kind: "menu",
        host: "chatgpt.com",
        title: "Plugins",
        headerAction: { label: "+", marked: true },
        rows: [
          { label: "Kalender", chevron: true },
          { label: "Drive", chevron: true },
        ],
      },
      3: {
        kind: "menu",
        host: "chatgpt.com",
        title: "Plugins",
        headerAction: { label: "+" },
        popover: [
          { label: "Plugins durchsuchen" },
          { label: "Benutzerdefinierten MCP-Server hinzufügen", marked: true },
        ],
        rows: [{ label: "Kalender", chevron: true }],
      },
    },
    form: {
      kind: "form",
      host: "chatgpt.com",
      title: "Benutzerdefinierten MCP-Server hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 4 },
        { label: "Verbindung", value: { kind: "url" }, step: 4 },
        { label: "Authentifizierung", value: "OAuth", step: 4 },
      ],
      check: { label: "Ich verstehe und möchte fortfahren", step: 5 },
      button: { label: "Als Plugin erstellen", step: 5 },
    },
  },
  gemini: {
    menus: {
      2: {
        kind: "menu",
        host: "gemini.google.com",
        title: "Settings",
        rows: [
          { label: "Activity", chevron: true },
          { label: "Connected Apps", icon: "square.grid.2x2", chevron: true, marked: true },
        ],
      },
    },
    form: {
      kind: "form",
      host: "gemini.google.com",
      title: "Custom apps",
      fields: [{ label: "MCP server URL", value: { kind: "url" }, step: 3 }],
      button: { label: "Next", step: 4 },
    },
  },
  other: {
    form: {
      kind: "form",
      host: "Einstellungen",
      title: "MCP-Server hinzufügen",
      fields: [
        { label: "Name", value: CONNECTOR_NAME, step: 1 },
        { label: "URL", value: { kind: "url" }, step: 1 },
        { label: "Anmeldung", value: "OAuth", step: 2 },
      ],
      button: { label: "Hinzufügen", step: 3 },
    },
  },
};

/** The drawn screenshot for step `n` (1-based) of `choice`, or null when the step has none. */
export function shotFor(choice: AssistantChoice, n: number): Shot | null {
  const entry = SHOTS[choice];
  if (!entry || n < 1) return null;
  const menu = entry.menus?.[n];
  if (menu) return menu;
  const { form } = entry;
  if (!form) return null;
  const steps = [...form.fields.map((field) => field.step), form.check?.step, form.button.step];
  return steps.includes(n) ? form : null;
}

/** All 1-based step indices that have a drawn screenshot for `choice` (used by tests to check against step counts). */
export function shotStepNumbers(choice: AssistantChoice): readonly number[] {
  const entry = SHOTS[choice];
  if (!entry) return [];
  const menuSteps = Object.keys(entry.menus ?? {}).map(Number);
  const formSteps = entry.form
    ? [...entry.form.fields.map((field) => field.step), entry.form.check?.step, entry.form.button.step].filter(
        (n): n is number => n !== undefined,
      )
    : [];
  return [...new Set([...menuSteps, ...formSteps])].sort((a, b) => a - b);
}
