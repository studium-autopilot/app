import { describe, expect, it } from "vitest";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import subscription from "../../fixtures/ilias-pages/calendar-subscription.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import { parseHtml } from "../html/tree";
import { isIliasCalendarFeedUrl, readCalendarFeedLink, readSubscriptionModalUrl } from "./calendar";

const I = "https://ovidius.uni-tuebingen.de";

describe("calendar subscription", () => {
  const MODAL = `${I}/ilias.php?baseClass=ildashboardgui&cmdNode=x1:y2&cmdClass=ilcalendarsubscriptiongui&cmd=getModalForSubscription&category_id=0&seed=2026-11-01&cmdMode=asynch`;
  it("finds the modal address in the page script, also in JSON escaping", () => {
    expect(
      readSubscriptionModalUrl(
        parseHtml(calendar),
        `${I}/ilias.php?baseClass=ildashboardgui&cmdClass=ilcalendarinboxgui`,
      ),
    ).toMatchObject({ kind: "ok", value: MODAL });
    const json = calendar.replace(
      '"ajaxRenderUrl":"ilias.php?baseClass=ildashboardgui&cmdNode=x1:y2&cmdClass=ilcalendarsubscriptiongui',
      '"ajaxRenderUrl":"\\/ilias.php?baseClass=ildashboardgui\\u0026cmdNode=x1:y2\\u0026cmdClass=ilcalendarsubscriptiongui',
    );
    expect(json).toContain("\\u0026cmdClass");
    expect(readSubscriptionModalUrl(parseHtml(json), `${I}/`)).toMatchObject({ kind: "ok", value: MODAL });
    expect(
      readSubscriptionModalUrl(parseHtml(calendar.split("ilcalendarsubscriptiongui").join("ilcalendarxgui")), `${I}/`)
        .kind,
    ).toBe("unknown");
    expect(readSubscriptionModalUrl(parseHtml(iliasLogin), `${I}/`).kind).toBe("login");
  });

  it("reads the feed link to store, the limited one when there are both", () => {
    const base = `${I}/calendar.php?client_id=pr02&token=Erfunden0Schluessel0fuer0Tests0x&limited=`;
    expect(readCalendarFeedLink(parseHtml(subscription), MODAL)).toMatchObject({ kind: "ok", value: `${base}1` });
    const fullOnly = subscription.split(`${base}1`).join(`${base}0`);
    expect(readCalendarFeedLink(parseHtml(fullOnly), MODAL)).toMatchObject({ kind: "ok", value: `${base}0` });
    expect(readCalendarFeedLink(parseHtml(subscription.split("token=").join("tok=")), MODAL).kind).toBe("unknown");
    expect(isIliasCalendarFeedUrl("https://evil.example/calendar.php?client_id=a&token=b")).toBe(false);
    expect(isIliasCalendarFeedUrl(`${I}:8443/calendar.php?client_id=a&token=b`)).toBe(false);
  });
});
