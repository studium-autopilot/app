/**
 * A mailto link as the new mail it asks for (RFC 6068): recipients, copies, subject and text. The link's writer is a stranger: a
 * broken escape leaves its field out, and nothing but these fields is taken (an "attach" would name a file of the student's).
 */
import { decodeComponent } from "../../runtime/decode";

export interface MailLink {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  text: string;
}

export function readMailto(href: string): MailLink {
  const [addresses = "", query = ""] = href.replace(/^mailto:/i, "").split(/\?(.*)/s);
  const fields = new Map<string, string[]>();
  for (const pair of query.split("&")) {
    const [name = "", value = ""] = pair.split(/=(.*)/s);
    const decoded = decodeComponent(value);
    // A field's name may be escaped as well.
    const key = decodeComponent(name)?.toLowerCase();
    if (key && decoded) fields.set(key, [...(fields.get(key) ?? []), decoded]);
  }
  const list = (key: string) => (fields.get(key) ?? []).join(", ");
  const line = (key: string) => (fields.get(key)?.[0] ?? "").replace(/\s+/g, " ").trim();
  return {
    to: [decodeComponent(addresses) ?? "", list("to")].filter(Boolean).join(", "),
    cc: list("cc"),
    bcc: list("bcc"),
    subject: line("subject"),
    text: (fields.get("body") ?? []).join("\n").replace(/\r\n?/g, "\n"),
  };
}
