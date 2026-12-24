/**
 * The schematic screenshots `GuideShot.tsx` draws for the setup guide: form dialogs (`kind: "form"`) and menu or list views
 * (`kind: "menu"`), drawn rather than bundled as bitmaps that break in dark mode or at large text. Every label is the vendor's
 * own, from its help pages on 24.12.2026; what those pages don't name is drawn as a grey bar (`null`), never made up.
 * Claude: support.claude.com/de/articles/11175166 and claude.com/docs/connectors/building/directory-vs-custom. ChatGPT:
 * help.openai.com/de-de/articles/12584461 and …/11487775. Gemini: support.google.com/gemini/answer/17209137.
 */
import type { SFSymbol } from "expo-symbols";

/** The name the connector gets in the assistant; the sign-in page names the app the same way. */
export const CONNECTOR_NAME = "Studium Autopilot";

/** A field of a drawn form dialog: its label and what goes in it. */
export interface ShotField {
  label: string;
  /** `url` stands for the connector's address, filled in where the picture is drawn. */
  value: string | { kind: "url" };
  marked?: boolean;
}

/** A picture of one form dialog: where it is, its title, its fields and its one button. */
export interface FormShot {
  kind: "form";
  host: string;
  title: string;
  fields: readonly ShotField[];
  /** A box to tick in the dialog, above the button (ChatGPT's risk notice). */
  check?: { label: string; marked?: boolean };
  button: { label: string; marked?: boolean };
}

/** One item in a drawn list or menu; a `null` label is an entry the picture only hints at. */
export interface MenuShotItem {
  label: string | null;
  icon?: SFSymbol;
  marked?: boolean;
  /** The button at the row's end, the place to tap instead of the row. */
  button?: string;
}

/** A picture of a list, with the button in its head and the menu that button opened. */
export interface MenuShot {
  kind: "menu";
  host: string;
  title: string;
  headerAction?: string;
  popover?: readonly MenuShotItem[];
  rows: readonly MenuShotItem[];
}

export type Shot = FormShot | MenuShot;

const URL_VALUE = { kind: "url" } as const;
const HINTED: MenuShotItem = { label: null };

/** Claude's dialog as its install link opens it: filled in, only the button left. */
export const CLAUDE_FILLED: FormShot = {
  kind: "form",
  host: "Claude",
  title: "Benutzerdefinierten Connector hinzufügen",
  fields: [
    { label: "Name", value: CONNECTOR_NAME },
    { label: "Remote-MCP-Server-URL", value: URL_VALUE },
  ],
  button: { label: "Hinzufügen", marked: true },
};

export const CLAUDE_MENU: MenuShot = {
  kind: "menu",
  host: "Claude",
  title: "Connectoren",
  headerAction: "+ Hinzufügen",
  popover: [HINTED, { label: "Benutzerdefinierten Connector hinzufügen", marked: true }],
  rows: [HINTED],
};

export const CLAUDE_EMPTY: FormShot = {
  ...CLAUDE_FILLED,
  host: "Claude",
  fields: [{ label: "Remote-MCP-Server-URL", value: URL_VALUE, marked: true }],
  button: { label: "Weiter" },
};

export const CLAUDE_CONNECT: MenuShot = {
  kind: "menu",
  host: "Claude",
  title: "Connectoren",
  rows: [{ label: CONNECTOR_NAME, button: "Verbinden", marked: true }, HINTED],
};

export const CHATGPT_MENU: MenuShot = {
  kind: "menu",
  host: "chatgpt.com/plugins",
  title: "Plugins",
  headerAction: "+",
  popover: [HINTED, { label: "Benutzerdefinierten MCP-Server hinzufügen", marked: true }],
  rows: [HINTED],
};

const chatgptForm = (create: boolean): FormShot => ({
  kind: "form",
  host: "chatgpt.com/plugins",
  title: "Benutzerdefinierten MCP-Server hinzufügen",
  fields: [
    { label: "Name", value: CONNECTOR_NAME, marked: !create },
    { label: "Verbindung", value: URL_VALUE, marked: !create },
    { label: "Authentifizierung", value: "OAuth", marked: !create },
  ],
  ...(create ? { check: { label: "Ich verstehe und möchte fortfahren", marked: true } } : {}),
  button: { label: "Als Plugin erstellen", marked: create },
});
export const CHATGPT_FORM = chatgptForm(false);
export const CHATGPT_CREATE = chatgptForm(true);

export const CHATGPT_INSTALL: MenuShot = {
  kind: "menu",
  host: "chatgpt.com/plugins",
  title: "Plugins",
  rows: [{ label: CONNECTOR_NAME, button: "Plugin installieren", marked: true }, HINTED],
};

const geminiForm = (next: boolean): FormShot => ({
  kind: "form",
  host: "gemini.google.com/apps",
  title: "Custom apps",
  fields: [{ label: "Add a custom app link to get started", value: URL_VALUE, marked: !next }],
  button: { label: "Next", marked: next },
});
export const GEMINI_ADDRESS = geminiForm(false);
export const GEMINI_NEXT = geminiForm(true);

/** Any other app's form: its labels differ, so the picture shows what goes in, one place marked per step. */
export const otherForm = (step: "address" | "login" | "save"): FormShot => ({
  kind: "form",
  host: "Einstellungen",
  title: "MCP-Server hinzufügen",
  fields: [
    { label: "Name", value: CONNECTOR_NAME, marked: step === "address" },
    { label: "URL", value: URL_VALUE, marked: step === "address" },
    { label: "Anmeldung", value: "OAuth", marked: step === "login" },
  ],
  button: { label: "Hinzufügen", marked: step === "save" },
});
