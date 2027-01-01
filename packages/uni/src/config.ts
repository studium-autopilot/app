/**
 * University of Tübingen endpoints and the limits this package applies to them. Everything host- or path-specific lives here,
 * so a second university would be a second table rather than a fork.
 */
import type { MailServer, MainFolder } from "./mail/types";

/** A service the Uni-Login signs in to; "mail" is IMAP and SMTP. */
export type ServiceId = "ilias" | "alma" | "mail";
/**
 * A session belongs to exactly one service and may only reach that service's hosts: those of the Uni-Login, the
 * Studierendenwerk's public meal plans (`mensa`), which need no login and get no cookies or form data from the others, and the
 * university's public website (`uni-web`), asked only after an ILIAS or Alma request timed out (`http/timeoutProbe.ts`).
 */
export type SessionService = ServiceId | "mensa" | "uni-web";

export const ILIAS_ORIGIN = "https://ovidius.uni-tuebingen.de";
export const IDP_ORIGIN = "https://idp.uni-tuebingen.de";
export const ALMA_ORIGIN = "https://alma.uni-tuebingen.de";

export const ILIAS_HOST = "ovidius.uni-tuebingen.de";
export const IDP_HOST = "idp.uni-tuebingen.de";
export const ALMA_HOST = "alma.uni-tuebingen.de";
/** The Studierendenwerk Tübingen-Hohenheim, whose site serves the meal plans (`mensa/`). */
export const MENSA_HOST = "www.my-stuwe.de";
export const MAIL_IMAP_HOST = "mailserv.uni-tuebingen.de";
export const MAIL_SMTP_HOST = "smtpserv.uni-tuebingen.de";
/** The university's website; `www.uni-tuebingen.de` redirects here (measured 21.11.2026). */
export const UNI_WEB_HOST = "uni-tuebingen.de";
/**
 * The one request of the timeout probe: a 255-byte text file (200 from a home connection outside the university network,
 * measured 21.11.2026). Since 13.11.2026 the university lets connections from outside reach ILIAS and Alma only through eduVPN:
 * they time out, with no refusal and no error page, while its website, the IdP and mail stay open (measured 13.–21.11.2026).
 */
export const UNI_WEB_PROBE_URL = "https://uni-tuebingen.de/robots.txt";
/** Asked once before a first sign-in (`http/reach.ts`); whether the file exists doesn't matter. */
export const ILIAS_REACH_URL = `${ILIAS_ORIGIN}/robots.txt`;

/**
 * Hosts per service, checked on every request and on the final URL after redirects. An ILIAS session never reaches Alma and
 * the reverse, so a redirect can't carry one service's cookies or form data to the other.
 */
export const SERVICE_HOSTS: Readonly<Record<SessionService, readonly string[]>> = {
  ilias: [ILIAS_HOST, IDP_HOST],
  alma: [ALMA_HOST],
  mensa: [MENSA_HOST],
  mail: [MAIL_IMAP_HOST, MAIL_SMTP_HOST],
  "uni-web": [UNI_WEB_HOST],
};

/** Services whose requests go out without cookies and keep none: the website probe carries nothing of a login. */
export const COOKIELESS_SERVICES: ReadonlySet<SessionService> = new Set<SessionService>(["uni-web"]);

/**
 * The two mail servers (measured 11.11.2026): IMAP is TLS from the first byte (143 is closed), SMTP submission starts in plain
 * text and is upgraded with STARTTLS (465 is closed). The native socket module and the Node probe connect only to these.
 */
export const MAIL_SERVERS: Readonly<Record<MailServer, { host: string; port: number; tls: "implicit" | "starttls" }>> =
  {
    imap: { host: MAIL_IMAP_HOST, port: 993, tls: "implicit" },
    smtp: { host: MAIL_SMTP_HOST, port: 587, tls: "starttls" },
  };

/**
 * Folder names when the server marks none with SPECIAL-USE (\Sent, \Drafts); the university's Cyrus marks none and keeps
 * them under "Mail/" (measured 11.11.2026).
 */
export const MAIL_FOLDERS: Readonly<Record<MainFolder, string>> = {
  inbox: "INBOX",
  sent: "Mail/sent",
  drafts: "Mail/drafts",
};

/** The trash where the server marks none with \Trash; used only when the server lists it. */
export const MAIL_TRASH = "Mail/trash";

/** The right-hand side of the Message-IDs the app writes. */
export const MAIL_MESSAGE_ID_DOMAIN = "uni-tuebingen.de";

export const ILIAS_PATHS = {
  /** Starts the Shibboleth login; redirects to the IdP form, or straight back while the IdP session is valid. */
  shibbolethLogin: "/shib_login.php",
  dashboard: "/ilias.php?baseClass=ilDashboardGUI&cmd=show",
  memberships: "/ilias.php?baseClass=ilmembershipoverviewgui",
  /** Redirects to the calendar page that holds the "subscribe" modal. */
  calendar: "/ilias.php?baseClass=ilDashboardGUI&cmd=jumpToCalendar",
  /** One redirect to the object's page; `goto.php/<type>/<ref>` permalinks of folders, groups and courses take two. */
  repositoryObject: "/ilias.php?baseClass=ilrepositorygui&ref_id=",
  /** Session info page, where a session's materials are listed. */
  sessionInfo: "/ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=",
  calendarFeed: "/calendar.php",
} as const;

export const ALMA_PATHS = {
  start: "/alma/pages/cs/sys/portal/hisinoneStartPage.faces",
  /** The login form posts here with `category=auth.login`. */
  loginAction: "/alma/rds",
  /** type=4 ends the session (checked on 18.10.2026; the page's own link uses type=3). */
  logout: "/alma/rds?state=user&type=4&category=auth.logout",
  timetable: "/alma/pages/plan/individualTimetable.xhtml?_flowId=individualTimetableSchedule-flow",
  timetableFeed: "/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces",
  /** A course's page ("Veranstaltung"), with `_flowId=detailView-flow&unitId=…&periodId=…`; the timetable feed links it. */
  courseDetails: "/alma/pages/startFlow.xhtml",
  /** "Belegungen": the student's course registrations and exam sign-ups, read once a day. */
  enrollments:
    "/alma/pages/cm/exa/enrollment/info/start.xhtml?_flowId=searchOwnEnrollmentInfo-flow" +
    "&navigationPosition=hisinoneMeinStudium%2ChisinoneOwnEnrollmentList&recordRequest=true",
  /** "Studienservice": its tab "Meine Studiengänge" has the degree, PO and Fachsemester. */
  studyService:
    "/alma/pages/cm/stu/studyService/start.xhtml?_flowId=studyservice-flow" +
    "&navigationPosition=hisinoneMeinStudium%2ChisinoneStudyservice&recordRequest=true",
} as const;

export interface ThrottleLimits {
  /** Requests in flight at once; a request keeps its slot across its redirects. */
  parallel: number;
  /** Minimum time between two request starts. */
  spacingMs: number;
}

/**
 * Load on the university's servers: ILIAS ≤ 4 parallel and ≥ 250 ms apart (≤ 4 requests/s, about what PFERD does by default: one
 * request after the other without a pause, measured at 3.5/s; Philip, 14.12.), Alma one request per 2 s, mail
 * one IMAP command (or one whole SMTP submission) at a time, starts ≥ 400 ms apart. The Studierendenwerk's site gets one
 * request at a time, a second apart (a page opens one canteen's plan), and so does the university's website (the probe, which
 * also reuses an answer for minutes: `http/timeoutProbe.ts`).
 */
export const THROTTLE: Readonly<Record<SessionService, ThrottleLimits>> = {
  ilias: { parallel: 4, spacingMs: 250 },
  alma: { parallel: 1, spacingMs: 2000 },
  mensa: { parallel: 1, spacingMs: 1000 },
  mail: { parallel: 1, spacingMs: 400 },
  "uni-web": { parallel: 1, spacingMs: 1000 },
};

export const LIMITS = {
  /** ILIAS pages are 100–200 KB; anything near this is not a page. */
  pageMaxBytes: 20 * 1024 * 1024,
  /** iOS can leave a request pending when the app goes to the background; without a limit it would hang forever. */
  pageTimeoutMs: 60_000,
  /**
   * The first answer from a host that hasn't answered for `contactFreshMs` (`http/hostContact.ts`): outside the university
   * network ILIAS and Alma never answer, and a refresh should say so within seconds. Measured once through eduVPN (22.11.2026,
   * evening, anonymous pages): the first byte after 0.13 s from ILIAS, 0.35 s from Alma's start page. The rest of the 15 s is
   * for a busy day; a server that takes longer to begin answering after five silent minutes reads as not answering this once.
   */
  firstAnswerTimeoutMs: 15_000,
  /** A host that answered within this time gets every request's whole limit for its first answer. */
  contactFreshMs: 5 * 60_000,
  /** Large files over a slow mobile connection. */
  fileTimeoutMs: 300_000,
  /** The website probe: a few hundred bytes, from a server that answers within a second from anywhere. */
  probeTimeoutMs: 10_000,
  probeMaxBytes: 64 * 1024,
  /** ILIAS before a first sign-in: the student is waiting to type, and ILIAS answers within a second (`firstAnswerTimeoutMs`). */
  reachTimeoutMs: 8_000,
  /** SAML rounds after the IdP form; some IdPs chain more than one auto-submit form. */
  samlRounds: 3,
} as const;

export const MAIL_LIMITS = {
  /** An attachment the app downloads, decoded. */
  attachmentMaxBytes: 30 * 1024 * 1024,
  /** The attachments of one outgoing mail together, before encoding; the server's SIZE (60 MB measured) also applies. */
  outgoingAttachmentsMaxBytes: 25 * 1024 * 1024,
  /** Waiting for the next bytes of an answer; iOS can leave a socket silent when the app was in the background. */
  readTimeoutMs: 60_000,
  /** The answer after the last byte of a mail (the server may scan a large one first). */
  submitTimeoutMs: 300_000,
  /** At most one new connection per server in this time, so no bug or outage turns into a stream of logins. */
  connectSpacingMs: 30_000,
  /** An idle IMAP connection older than this is checked with NOOP before it is used again. */
  idleCheckMs: 60_000,
  /** The text part of a mail is read up to this many bytes. */
  bodyMaxBytes: 2 * 1024 * 1024,
  /** What a list reads of each mail's text for its preview line; an HTML mail begins with styles. */
  previewBytes: 600,
  previewHtmlBytes: 6_000,
  previewChars: 160,
  /** Mails of one conversation read per folder. */
  conversationMax: 30,
  /** Characters of readable text kept from one mail, and blocks; the rest is cut (`MailMessage.truncated`). */
  textMaxChars: 200_000,
  blocksMax: 5_000,
  /** One IMAP answer (a literal or a line); the largest legitimate one is an attachment at base64 size. */
  responseMaxBytes: 48 * 1024 * 1024,
} as const;

export const CODE_URL = "https://github.com/studium-autopilot";

/** Identifies the app to the university, with a link to the code. */
export function userAgent(appVersion: string): string {
  return `StudiumAutopilot/${appVersion || "0"} (+${CODE_URL})`;
}
