/**
 * The demo ILIAS (ovidius) and its IdP behind one state, because the SAML assertion links them. It behaves like the measured
 * flow, so the real `shibbolethPasswordLogin` and `createIliasClient` run unchanged: pages without a session redirect to the
 * login page; shib_login.php → IdP (form, or straight to SAML while the IdP session lives); the password POST answers 302;
 * permalinks redirect twice. User name "demo" with any non-empty password logs in; any other user name is rejected.
 */
import { IDP_ORIGIN, ILIAS_ORIGIN, ILIAS_PATHS } from "@studium-autopilot/uni";
import type { DemoDay } from "../dates";
import type { DocumentRevision } from "../documents/files";
import {
  DEMO_USERNAME,
  fileReply,
  html,
  notFound,
  query,
  redirect,
  calendarReply,
  type DemoReply,
  type DemoRequest,
} from "../http";
import { iliasCalendarFeed } from "./calendarFeed";
import { idpLoginPage, idpRejectedPage, samlPostPage, SSO_PATH } from "./idp";
import { LOGOUT_TOKEN, fileUrl } from "./markup";
import {
  CALENDAR_CLIENT,
  CALENDAR_TOKEN,
  calendarPage,
  commandClassOf,
  coursePage,
  dashboardPage,
  folderPage,
  iliasLoginPage,
  membershipsPage,
  noAccessPage,
  objectPage,
  sessionPage,
  subscriptionModal,
} from "./pages";
import { iliasWorld, type IliasWorld, type Located } from "./world";

export interface UniServers {
  ilias(request: DemoRequest): DemoReply;
  idp(request: DemoRequest): DemoReply;
}

const DASHBOARD = ILIAS_ORIGIN + ILIAS_PATHS.dashboard;
const LOGIN = `${ILIAS_ORIGIN}/login.php?target=&cmd=force_login&lang=de`;
const ROOT = `${ILIAS_ORIGIN}/goto.php/root/1`;

const typeOf = (located: Located): string =>
  located.kind === "course"
    ? "crs"
    : located.node.kind === "folder" || located.node.kind === "object"
      ? located.node.type
      : located.node.kind === "session"
        ? "sess"
        : "file";

export function createUniServers(deps: {
  day: () => DemoDay;
  revision: () => DocumentRevision;
  large?: boolean;
}): UniServers {
  const iliasSessions = new Set<string>();
  const idpSessions = new Set<string>();
  const assertions = new Set<string>();
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}${(++counter).toString(16).padStart(8, "0")}`;

  const world = (): { world: IliasWorld; day: DemoDay } => {
    const day = deps.day();
    return { world: iliasWorld(day, deps.revision(), deps.large), day };
  };

  function container(located: Located | null, ref: number, day: DemoDay): DemoReply {
    if (!located) return redirect(ROOT);
    if (located.kind === "course") return html(coursePage(located.node, day));
    const node = located.node;
    if (node.kind === "folder")
      return node.type === "grp" && node.member === false ? redirect(ROOT) : html(folderPage(node, day));
    if (node.kind === "session") return html(sessionPage(node, day));
    if (node.kind === "object") return html(objectPage(node));
    return redirect(fileUrl(ref));
  }

  function repository(request: DemoRequest, found: IliasWorld, day: DemoDay): DemoReply {
    const ref = Number(query(request, "ref_id") ?? "");
    const command = (query(request, "cmd") ?? "").toLowerCase();
    if (command === "sendfile" || command === "downloadfile") {
      const fileRef = command === "sendfile" ? ref : Number(/(\d+)$/.exec(query(request, "file_id") ?? "")?.[1] ?? "");
      const located = found.find(fileRef);
      if (located?.kind !== "node" || located.node.kind !== "file") return redirect(ROOT);
      const title = located.node.title.replace(new RegExp(`\\.${located.node.file.extension}$`), "");
      return fileReply(title, located.node.file.extension, located.node.file.bytes());
    }
    const located = found.find(ref);
    if (!located) return redirect(ROOT);
    const type = typeOf(located);
    if (command === "view" || command === "infoscreen") return container(located, ref, day);
    if (type === "copa") return { status: 500, headers: {}, body: "" }; // measured: content pages fail on this URL
    if (type === "sess")
      return redirect(`${ILIAS_ORIGIN}/ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=${ref}`);
    if (type === "file") return redirect(fileUrl(ref));
    if (type === "exc" || type === "frm" || type === "webr") return container(located, ref, day);
    return redirect(
      `${ILIAS_ORIGIN}/ilias.php?baseClass=ilrepositorygui&cmdNode=yt:ni&cmdClass=${commandClassOf(type)}&cmd=view&ref_id=${ref}`,
    );
  }

  function goto(path: string, found: IliasWorld, day: DemoDay): DemoReply {
    const match = /^\/goto\.php\/([a-z]+)\/(\d+)(\/download)?$/.exec(path);
    if (!match) return notFound();
    const [, type, refText, download] = match;
    const ref = Number(refText);
    if (type === "root") return html(noAccessPage());
    const located = found.find(ref);
    if (!located || typeOf(located) !== type) return redirect(ROOT);
    if (type === "file") return download ? redirect(fileUrl(ref)) : redirect(ROOT);
    if (type === "copa") return container(located, ref, day);
    return redirect(`${ILIAS_ORIGIN}${ILIAS_PATHS.repositoryObject}${ref}`);
  }

  function loggedInPage(request: DemoRequest, sid: string): DemoReply {
    const { world: found, day } = world();
    const path = request.parsed.path;
    if (path.startsWith("/goto.php/")) return goto(path, found, day);
    if (path !== "/ilias.php") return notFound();
    const base = (query(request, "baseClass") ?? "").toLowerCase();
    const commandClass = (query(request, "cmdClass") ?? "").toLowerCase();
    const command = query(request, "cmd") ?? "";
    if (base === "ildashboardgui") {
      if (commandClass === "ilcalendarsubscriptiongui" && command === "getModalForSubscription")
        return html(subscriptionModal());
      if (commandClass === "ilcalendarinboxgui") return html(calendarPage(day));
      if (command === "jumpToCalendar") {
        return redirect(
          `${ILIAS_ORIGIN}/ilias.php?baseClass=ilDashboardGUI&cmdNode=x1:y2&cmdClass=ilcalendarinboxgui&cmd=show&seed=${day.today}`,
        );
      }
      return html(dashboardPage());
    }
    if (base === "ilmembershipoverviewgui") {
      const title = day.winter.replace(/^WS (\d{4})\/(\d\d)$/, "Wintersemester $1/$2");
      return html(membershipsPage(found.courses, found.groups, title));
    }
    if (base === "ilstartupgui" && command === "doLogout") {
      if (query(request, "rtoken") === LOGOUT_TOKEN) iliasSessions.delete(sid);
      return redirect(LOGIN);
    }
    if (base === "ilrepositorygui") return repository(request, found, day);
    return notFound();
  }

  function ilias(request: DemoRequest): DemoReply {
    const path = request.parsed.path;
    const sid = request.cookies.get("PHPSESSID") ?? "";
    const loggedIn = iliasSessions.has(sid);
    if (path === ILIAS_PATHS.calendarFeed) {
      const ok = query(request, "token") === CALENDAR_TOKEN && query(request, "client_id") === CALENDAR_CLIENT;
      // A dead token gets what the real ILIAS sends: 200 with an empty page.
      if (!ok) return html("");
      const current = world();
      return calendarReply(iliasCalendarFeed(current.world, current.day));
    }
    if (path === ILIAS_PATHS.shibbolethLogin) {
      return loggedIn
        ? redirect(DASHBOARD)
        : redirect(`${IDP_ORIGIN}${SSO_PATH}?SAMLRequest=RGVtb0F1dGhuUmVxdWVzdA%3D%3D&RelayState=ss%3Amem%3Ademo`);
    }
    if (path === "/Shibboleth.sso/SAML2/POST" && request.method === "POST") {
      const assertion = request.form.get("SAMLResponse") ?? "";
      if (!assertions.delete(assertion)) return html(iliasLoginPage());
      const fresh = nextId("ilsess");
      iliasSessions.add(fresh);
      return redirect(DASHBOARD, { PHPSESSID: fresh, ilClientId: CALENDAR_CLIENT });
    }
    if (path === "/login.php") return html(iliasLoginPage());
    if (!loggedIn) return redirect(LOGIN, sid ? undefined : { PHPSESSID: nextId("anon") });
    return loggedInPage(request, sid);
  }

  function idp(request: DemoRequest): DemoReply {
    if (request.parsed.path !== SSO_PATH) return notFound();
    const execution = query(request, "execution");
    const session = request.cookies.get("shib_idp_session") ?? "";
    const saml = () => {
      const assertion = nextId("RGVtb0Fzc2VydGlvbg");
      assertions.add(assertion);
      return html(samlPostPage(assertion));
    };
    if (request.method === "POST") {
      const username = (request.form.get("j_username") ?? "").trim().toLowerCase();
      const password = request.form.get("j_password") ?? "";
      if (username !== DEMO_USERNAME || !password) return html(idpRejectedPage());
      const fresh = nextId("idp");
      idpSessions.add(fresh);
      return redirect(`${SSO_PATH}?execution=e1s2`, { shib_idp_session: fresh });
    }
    if (idpSessions.has(session) && (execution === null || execution === "e1s2")) return saml();
    if (execution === null) return redirect(`${IDP_ORIGIN}${SSO_PATH}?execution=e1s1`, { JSESSIONID: nextId("flow") });
    return html(idpLoginPage());
  }

  return { ilias, idp };
}
