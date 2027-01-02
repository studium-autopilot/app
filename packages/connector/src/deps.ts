/**
 * What the connector's HTTP endpoints need from the platform, passed in once: the store, crypto, the clock, the pepper (a Worker
 * secret), the fetcher for client metadata documents, the sources of public data, and the renderer of the consent and error
 * pages. Pages are the Worker's: packages write no German (AGENTS.md), so the package says which page with which facts.
 */
import type { Clock } from "@studium-autopilot/core";
import type { Attester } from "./attest/attester";
import type { CentralSource } from "./open/central";
import type { Platform } from "./crypto";
import type { FileWaking } from "./file/fileAccess";
import type { HttpResponse } from "./http";
import type { MensaSource } from "./mensa";
import type { MetadataFetcher } from "./oauth/clients";
import type { ClientInfo, ConnectorStore } from "./store";

export type PageView =
  /**
   * The code form, the sign-in sealed into `session`; again after a wrong code. `redirectHost`: where a known web client's access
   * goes, when that isn't its own host. `approve`: for a known client, the page's "In der App bestätigen" (docs/connector.md):
   * `wait`, the address of the wait for the app's answer, and `open`, the link that opens the app on this
   * device, which a phone follows with the same tap.
   */
  | {
      kind: "consent";
      session: string;
      client: ClientInfo;
      formAction: string;
      redirectHost?: string;
      wrongCode?: true;
      approve?: { wait: string; open: string };
    }
  /**
   * The wait for the app's answer, reloaded after `refresh` seconds from `wait`: on a computer the QR code of `link` (the universal
   * link a phone's camera opens in the app), on a phone a button that opens the app with `open`; and the way back to the code form.
   */
  | {
      kind: "approval-wait";
      session: string;
      client: ClientInfo;
      formAction: string;
      redirectHost?: string;
      wait: string;
      refresh: number;
      link: string;
      open: string;
      /** The browser runs on Windows, so the app may be on this very computer. */
      windows: boolean;
    }
  /** `/approve/<token>` opened in a browser rather than the app: what asks, and the button that opens the app with `open`. */
  | { kind: "approval-open"; client: Pick<ClientInfo, "kind" | "host">; redirectHost?: string; open: string }
  | { kind: "error"; reason: Exclude<PageError, "full">; client?: ClientInfo }
  /** `places`: the link's places for connections, `MAX_GRANTS` unless the link has its own. */
  | { kind: "error"; reason: "full"; client: ClientInfo; places: number };

export type PageError =
  /** The client id is no metadata URL that answered with a valid document, and no registered client. */
  | "unknown-client"
  /** The redirect isn't one the client named. */
  | "bad-redirect"
  | "bad-request"
  /** The sign-in took longer than 10 minutes, or the cookie belongs to another browser. */
  | "expired"
  /** The link's places for grants are taken (`MAX_GRANTS`, or the link's own cap). */
  | "full"
  /** The student deleted the link in the app while signing in. */
  | "unlinked"
  | "internal";

/** A page as the Worker writes it: status, headers (CSP and the like) and HTML. */
export type RenderPage = (view: PageView) => HttpResponse;

/**
 * A log line an alert watches: the connector refused something new because it is full, or because D1 didn't report the database's
 * size; or a request failed with an exception (D1 refusing writes past its daily limit, say), named by its endpoint
 * (docs/connector.md › Limits).
 */
export type Alert =
  | { alert: "connector_full"; links: number; bytes: number }
  | { alert: "size_unknown" }
  /** No invite is configured, so no student can link. */
  | { alert: "invite_unset" }
  /** The day's new links reached their cap: no student can link until 00:00 UTC. */
  | { alert: "links_today"; links: number }
  /** The day's links without an attestation (`openLink`) reached their cap: only attested devices and the invite link until 00:00 UTC. */
  | { alert: "open_links_today"; links: number }
  | { alert: "failed"; endpoint: string }
  /**
   * An attestation was refused, and why: many in a row mean a wrong app id or a change on Apple's side. `kind` only when it isn't
   * App Attest, as on the wire.
   */
  | { alert: "attest_refused"; reason: string; kind?: string }
  /** A phone was to be woken for a file, but the server has no working credentials for its push service (docs/connector.md › Files › Push). */
  | { alert: "apns_unset" }
  | { alert: "fcm_unset" };

export interface ServerDeps {
  store: ConnectorStore;
  platform: Platform;
  clock: Clock;
  /** 32 secret bytes: the HMAC key for pairing codes and part of what K waits under. */
  pepper: Uint8Array;
  /**
   * The invite, a Worker secret sent as `invite` to create a link (`POST /v1/link`); null refuses every link it would make. Phase
   * 3's gate: credentials are free otherwise, and 15 at their limits use up D1's day. Never built into the app, whose bundle is
   * public; an attestation (`attesters`) is the app's way in (phase 4).
   */
  invite: string | null;
  metadata: MetadataFetcher;
  renderPage: RenderPage;
  central: CentralSource;
  mensa: MensaSource;
  /** The server's version, as `serverInfo` names it. */
  version: string;
  alert?: (alert: Alert) => void;
  /**
   * The attesters whose switch is on, the same the relay's space creation takes (`attest/attester.ts`): a proof of one of their
   * kinds makes a link without the invite (`app/linkGate.ts`). A kind not among them is off: its challenge and its link answer
   * 403 `<kind>_off` (`app_attest_off`). Turning one on opens linking to every install that has it, so it waits for an alert
   * channel (docs/connector.md › App Attest).
   */
  attesters?: readonly Attester[];
  /**
   * Linking without an attestation (A039): the `open` attester (`attest/open.ts`, a proof of work) and the links it may make a
   * UTC day, counted with each link at `POST /v1/link`. Never one of `attesters`, so the relay's creation never takes it as an
   * attestation; absent while its switch (`LINK_OPEN`) is off, when its challenge and its link answer 403 `open_off`.
   */
  openLink?: { attester: Attester; perDay: number };
  /**
   * The consent page offers "In der App bestätigen" (docs/connector.md). Absent or false, it offers the code
   * alone and seals no request token, so nothing can be approved: off until the stores carry the build that answers the app's link
   * (`APPROVE_IN_APP`), since an older app opened by it shows an unknown page.
   */
  approveInApp?: boolean;
  /**
   * How `get_document` waits for a device and wakes it (docs/connector.md › Files): the platform's pauses and, where its credentials
   * are set, the pusher. Absent: no link is offered the tool.
   */
  files?: FileWaking;
}
