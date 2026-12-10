/**
 * Which of packages/uni's services a URL belongs to, by its host on that service's allowlist (`SERVICE_HOSTS`). The main process
 * keeps one session per service, so a request reaches only its own service's hosts, as on the phone. Mail has no session here:
 * its two servers are reached only through the mail gate (`mail/gate.ts`).
 */
import { SERVICE_HOSTS, isAllowedUrl, type SessionService } from "@studium-autopilot/uni";

export type DesktopService = Exclude<SessionService, "mail">;

export const DESKTOP_SERVICES: readonly DesktopService[] = ["ilias", "alma", "mensa", "uni-web"];

/** The service whose allowlist holds the URL (https, no credentials in it), else null: then nothing is sent. */
export function serviceOf(url: string): DesktopService | null {
  return DESKTOP_SERVICES.find((service) => isAllowedUrl(url, SERVICE_HOSTS[service])) ?? null;
}
