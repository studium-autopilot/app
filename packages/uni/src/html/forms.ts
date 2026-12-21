/**
 * The one form reader: what a browser would submit without the user typing or clicking. Passwords, files and buttons are
 * never fields; disabled controls are skipped; unchecked boxes are absent. Login flows add the username and password
 * themselves, at the moment they send.
 */
import { resolveUrl, type FormField } from "../http/url";
import { attr, findAll, findFirst, hasAttr, rawText, textOf } from "./query";
import type { ElementNode } from "./tree";

export interface FormButton {
  name: string;
  value: string;
  type: "submit" | "image";
}

export interface HtmlForm {
  /** Absolute; an empty action is the document URL (not <base>). */
  action: string;
  method: "GET" | "POST" | "DIALOG";
  id: string;
  name: string;
  /** In document order; a name may repeat. */
  fields: FormField[];
  /** Every control name (input, button, select, textarea), also those without a value. */
  names: string[];
  buttons: FormButton[];
}

const CONTROLS = new Set(["input", "button", "select", "textarea"]);
const NEVER_SENT = new Set(["password", "file", "submit", "image", "reset", "button"]);

function controlValue(element: ElementNode): string | null {
  if (element.name === "textarea") return rawText(element).replace(/^\r?\n/, "");
  if (element.name === "select") {
    const options = findAll(element, (e) => e.name === "option");
    const chosen = options.find((option) => hasAttr(option, "selected")) ?? options[0];
    if (!chosen) return null;
    return hasAttr(chosen, "value") ? attr(chosen, "value") : textOf(chosen);
  }
  const type = controlType(element);
  if (NEVER_SENT.has(type)) return null;
  if (type === "checkbox" || type === "radio")
    return hasAttr(element, "checked") ? (hasAttr(element, "value") ? attr(element, "value") : "on") : null;
  return attr(element, "value");
}

function controlType(element: ElementNode): string {
  return (attr(element, "type") || (element.name === "button" ? "submit" : "text")).trim().toLowerCase();
}

/** Buttons are never fields; only submit and image buttons are listed (they could be clicked to send the form). */
function isButton(element: ElementNode): boolean {
  return (
    element.name === "button" ||
    (element.name === "input" && ["submit", "image", "reset", "button"].includes(controlType(element)))
  );
}

export function readForms(root: ElementNode, documentUrl: string): HtmlForm[] {
  const baseElement = findFirst(root, (e) => e.name === "base" && hasAttr(e, "href"));
  const base =
    (baseElement && resolveUrl(attr(baseElement, "href").replace(/[\t\n\r]/g, ""), documentUrl)) || documentUrl;
  const forms = findAll(root, (e) => e.name === "form");
  const byId = new Map<string, ElementNode>();
  for (const form of forms) if (form.attrs.id && !byId.has(form.attrs.id)) byId.set(form.attrs.id, form);
  const owned = new Map<ElementNode, ElementNode[]>(forms.map((form) => [form, []]));
  for (const control of findAll(root, (e) => CONTROLS.has(e.name))) {
    const owner = hasAttr(control, "form") ? byId.get(attr(control, "form")) : findOwner(control);
    if (owner) owned.get(owner)?.push(control);
  }
  return forms.map((form) => {
    const rawAction = attr(form, "action")
      .replace(/[\t\n\r]/g, "")
      .trim();
    const method = attr(form, "method").trim().toUpperCase();
    const result: HtmlForm = {
      action: rawAction ? (resolveUrl(rawAction, base) ?? rawAction) : documentUrl,
      method: method === "POST" || method === "DIALOG" ? method : "GET",
      id: attr(form, "id"),
      name: attr(form, "name"),
      fields: [],
      names: [],
      buttons: [],
    };
    for (const control of owned.get(form) ?? []) {
      const name = attr(control, "name");
      if (!name) continue;
      if (!result.names.includes(name)) result.names.push(name);
      if (isButton(control)) {
        const type = controlType(control);
        if (type === "submit" || type === "image") result.buttons.push({ name, value: attr(control, "value"), type });
        continue;
      }
      if (hasAttr(control, "disabled")) continue;
      const value = controlValue(control);
      if (value !== null) result.fields.push([name, value]);
    }
    return result;
  });
}

function findOwner(control: ElementNode): ElementNode | null {
  for (let node = control.parent; node; node = node.parent) if (node.name === "form") return node;
  return null;
}

/** First value of a field, or null. */
export function fieldValue(form: HtmlForm, name: string): string | null {
  const field = form.fields.find(([fieldName]) => fieldName === name);
  return field ? field[1] : null;
}

/** The first form that has a control with this name. */
export function formWithControl(forms: readonly HtmlForm[], name: string): HtmlForm | null {
  return forms.find((form) => form.names.includes(name)) ?? null;
}
