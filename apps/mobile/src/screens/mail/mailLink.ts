/**
 * Links in a mail: http(s) in the browser, mailto as a new mail here; the mail package lets no other scheme through. The sender
 * wrote the link, so one whose text names another address than it leads to asks first: that is how a forged mail gets a login.
 */
import type { MailSpan } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { Linking } from "react-native";
import { copyText } from "../../platform/copyText";
import { showActionSheet } from "../../ui";
import { readMailto } from "./mailto";

const WEB = /^https?:\/\//i;

/** All of a link's text: a bold word in it makes several spans of one link, and none of them alone names the address. */
export function linkText(spans: readonly MailSpan[], at: number): string {
  const href = spans[at]?.href;
  let [from, to] = [at, at];
  while (from > 0 && spans[from - 1]?.href === href) from--;
  while (to + 1 < spans.length && spans[to + 1]?.href === href) to++;
  return spans
    .slice(from, to + 1)
    .map((span) => span.text)
    .join("");
}

/** What a name ends with: letters, or an international ending as browsers write it. */
const NAME = String.raw`(?:[\p{L}\d-]+\.)+(?:xn--[a-z\d-]+|\p{L}{2,})`;
/** Four numbers alone may be a chapter or a version; after "https://" they are an address. */
const HOST = String.raw`(?:https?:\/\/(?:[^\s/?#@]*@)?(\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:.]+\]|${NAME})|(?:[^\s/?#@]*@)?(${NAME}))`;
const ADDRESS = new RegExp(String.raw`^\s*${HOST}(?::\d+)?(?:[/?#]\S*)?\s*$`, "iu");

/** The host a web address names, without "www."; null for any other text. */
export function hostOf(text: string): string | null {
  const [, linked, bare] = ADDRESS.exec(text) ?? [];
  const host = linked ?? bare;
  return host ? host.toLowerCase().replace(/^www\./, "") : null;
}

/**
 * The host a browser goes to, read as browsers read an address and not as people do: a backslash ends the host like a slash, only
 * what follows the last @ is the host, whatever it looks like (a bare number, a name with "_"). `URL` isn't the same on every
 * platform the app runs on.
 */
export function targetHost(href: string): string {
  const rest = href
    .replace(/[\t\n\r]/g, "")
    .trim()
    .replace(/^https?:[/\\]*/i, "");
  const authority = /^[^/\\?#]*/.exec(rest)?.[0] ?? "";
  return authority
    .slice(authority.lastIndexOf("@") + 1)
    .replace(/:\d*$/, "")
    .replace(/\.$/, "")
    .toLowerCase()
    .replace(/^www\./, "");
}

/** The host the link's text claims, where it leads to another one; a page of the claimed host's own is no other. */
export function claimedHost(text: string, href: string): string | null {
  const claimed = hostOf(text);
  const real = targetHost(href);
  return !claimed || claimed === real || real.endsWith(`.${claimed}`) ? null : claimed;
}

export function openMailLink(href: string, text = ""): void {
  if (/^mailto:/i.test(href)) {
    const { to, cc, bcc, subject, text: body } = readMailto(href);
    const params = { an: to, kopie: cc, blindkopie: bcc, betreff: subject, text: body };
    return router.push({
      pathname: "/mail-neu",
      params: Object.fromEntries(Object.entries(params).filter(([, value]) => value)),
    });
  }
  if (!WEB.test(href)) return;
  const claimed = claimedHost(text, href);
  if (!claimed) return void Linking.openURL(href);
  showActionSheet(
    {
      title: `Dieser Link führt nicht zu ${claimed}, sondern zu ${targetHost(href) || href}.`,
      options: ["Trotzdem öffnen", "Abbrechen"],
      cancelButtonIndex: 1,
      destructiveButtonIndex: 0,
    },
    (index) => {
      if (index === 0) void Linking.openURL(href);
    },
  );
}

/** Where a link leads, before opening it: held down, as in Mail. */
export function showMailLink(href: string): void {
  const mail = /^mailto:/i.test(href);
  const address = mail ? readMailto(href).to : href;
  showActionSheet(
    {
      title: address,
      options: [mail ? "Neue Mail" : "Öffnen", mail ? "Adresse kopieren" : "Link kopieren", "Abbrechen"],
      cancelButtonIndex: 2,
    },
    (index) => {
      if (index === 0) openMailLink(href);
      if (index === 1) void copyText(address);
    },
  );
}
