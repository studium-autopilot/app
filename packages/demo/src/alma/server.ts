/**
 * The demo Alma: sessions by JSESSIONID, the login POST answers 302 to the start page (the real `almaPasswordLogin` sends it
 * with `redirect: "manual"`), logout ends the session, the timetable page carries the feed link and the feed itself needs no
 * session. "Studienservice" opens on another tab, as the real one did, and its tab's button posts the page's form to open "Meine
 * Studiengänge". The page "Belegungen" lists the registrations the variant gives for the day, else nothing. User name "demo" with any
 * non-empty password logs in.
 */
import type { RecordedDegree } from "@studium-autopilot/core";
import { ALMA_PATHS } from "@studium-autopilot/uni";
import type { DemoDay } from "../dates";
import type { DocumentRevision } from "../documents/files";
import {
  DEMO_USERNAME,
  calendarReply,
  html,
  notFound,
  query,
  redirect,
  type DemoReply,
  type DemoRequest,
} from "../http";
import {
  ALMA_FEED_HASH,
  ALMA_FEED_USER,
  ALMA_START,
  almaEnrollmentsPage,
  almaStudyServicePage,
  almaHomePage,
  almaRejectedPage,
  almaStartPage,
  almaTimetablePage,
  STUDY_TAB,
  type DemoRegistration,
} from "./pages";
import { DEMO_DEGREES } from "./degrees";
import { almaEmptyFeed, almaTimetableFeed, DEMO_EXCEPTIONS, type AlmaException, type AlmaSeries } from "./timetable";

export function createAlmaServer(deps: {
  day: () => DemoDay;
  revision?: () => DocumentRevision;
  /** Series after the demo's own in the timetable feed. */
  extra?: readonly AlmaSeries[];
  /** The shown week's changes by revision; by default the normal demo's. */
  exceptions?: readonly AlmaException[];
  /** A timetable without a course (the finished student). */
  empty?: true;
  /** The exam registrations the page "Belegungen" lists on a day; none by default. */
  registrations?: (day: DemoDay) => readonly DemoRegistration[];
  /** What "Meine Studiengänge" lists; by default the demo student's degree. */
  degrees?: readonly RecordedDegree[];
}): (request: DemoRequest) => DemoReply {
  const sessions = new Set<string>();
  let counter = 0;
  const nextId = () => `alma${(++counter).toString(16).padStart(8, "0")}`;

  return (request) => {
    const path = request.parsed.path;
    const sid = request.cookies.get("JSESSIONID") ?? "";
    const loggedIn = sessions.has(sid);
    const anonymous = () => html(almaStartPage(), 200, sid ? undefined : { JSESSIONID: nextId() });

    if (path === ALMA_PATHS.timetableFeed) {
      const ok = query(request, "user") === ALMA_FEED_USER && query(request, "hash") === ALMA_FEED_HASH;
      // A dead link gets what the real Alma sends: a complete calendar without events.
      return calendarReply(
        ok && !deps.empty
          ? almaTimetableFeed(deps.day(), deps.revision?.() ?? 2, deps.extra, deps.exceptions ?? DEMO_EXCEPTIONS)
          : almaEmptyFeed(),
      );
    }
    if (path === ALMA_PATHS.loginAction) {
      const category = query(request, "category");
      if (category === "auth.logout") {
        sessions.delete(sid);
        return redirect(ALMA_START);
      }
      if (category !== "auth.login" || request.method !== "POST") return notFound();
      const username = (request.form.get("asdf") ?? "").trim().toLowerCase();
      if (username !== DEMO_USERNAME || !request.form.get("fdsa")) return html(almaRejectedPage());
      sessions.delete(sid);
      const fresh = nextId();
      sessions.add(fresh);
      return redirect(ALMA_PATHS.start, { JSESSIONID: fresh });
    }
    if (path === ALMA_PATHS.start) return loggedIn ? html(almaHomePage()) : anonymous();
    if (path === ALMA_PATHS.timetable.split("?")[0]) return loggedIn ? html(almaTimetablePage()) : anonymous();
    if (path === ALMA_PATHS.enrollments.split("?")[0]) {
      if (!loggedIn) return anonymous();
      const day = deps.day();
      return html(almaEnrollmentsPage(day.semester, deps.registrations?.(day) ?? []));
    }
    if (path === ALMA_PATHS.studyService.split("?")[0]) {
      if (!loggedIn) return anonymous();
      const opens =
        request.method === "POST" && request.form.has(STUDY_TAB) && request.form.has("studyserviceForm_SUBMIT");
      if (request.method === "POST") return opens ? redirect(`${path}?_flowExecutionKey=e1s2`) : notFound();
      const open = query(request, "_flowExecutionKey") === "e1s2";
      return html(almaStudyServicePage(open ? (deps.degrees ?? DEMO_DEGREES) : null));
    }
    return notFound();
  };
}
