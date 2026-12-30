/**
 * A mailing list's way out from its List-Unsubscribe header (RFC 2369): an https page where it names one, else a mailto address.
 * The app only offers it; the student opens the page or sends the mail.
 */
import { safeHref } from "./spans";

export function unsubscribeOf(header: string): string | null {
  const links = (header.match(/<[^<>]{1,2000}>/g) ?? []).map((link) => safeHref(link.slice(1, -1).replace(/\s+/g, "")));
  const starting = (scheme: string) => links.find((link) => link?.toLowerCase().startsWith(scheme)) ?? null;
  return starting("https://") ?? starting("mailto:");
}
