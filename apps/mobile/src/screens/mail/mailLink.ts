/**
 * Links in a mail: http(s) in the browser, mailto as a new mail here; the mail package lets no other scheme through. The sender
 * wrote the link, so one whose text names another address than it leads to asks first: that is how a forged mail gets a login.
 */
import { router } from "expo-router";
import { Linking } from "react-native";
import { copyText } from "../../platform/copyText";
import { showActionSheet } from "../../ui";
import { readMailto } from "./mailto";

const WEB = /^https?:\/\//i;

/** The host a web address names, without "www."; null for any other text. */
export function hostOf(text: string): string | null {
  const host = /^\s*(?:https?:\/\/)?(?:[^\s/?#@]*@)?((?:[\p{L}\d-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#]\S*)?\s*$/iu.exec(
    text,
  )?.[1];
  return host ? host.toLowerCase().replace(/^www\./, "") : null;
}

/** The host the link's text claims, where it leads to another one; a page of the claimed host's own is no other. */
export function claimedHost(text: string, href: string): string | null {
  const claimed = hostOf(text);
  const real = hostOf(href);
  if (!claimed || !real || claimed === real || real.endsWith(`.${claimed}`)) return null;
  return claimed;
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
      title: `Dieser Link führt nicht zu ${claimed}, sondern zu ${hostOf(href) ?? href}.`,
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
