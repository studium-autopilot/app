import { describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import { DASHBOARD, ILIAS, get, html, redirect, rig } from "./testing/fakeUniversity";

const hostsReached = (hops: { url: string }[]) => hops.map((hop) => new URL(hop.url).host);

async function blocked(work: Promise<unknown>): Promise<string> {
  const error = await work.then(() => null, (caught: unknown) => caught);
  expect(error).toBeInstanceOf(UniError);
  return (error as UniError).kind;
}

describe("the main process's uni gate (AGENTS.md rule 10)", () => {
  it("refuses a URL off every service's allowlist before anything is sent, whatever the renderer asks", async () => {
    const { gate, hops } = rig({});
    for (const url of [
      "https://boese.example.org/sammeln",
      "http://ovidius.uni-tuebingen.de/ilias3/",
      "https://ovidius.uni-tuebingen.de.boese.example.org/",
      "https://ovidius.uni-tuebingen.de@boese.example.org/",
      "https://ovidius.uni-tuebingen.de:8443/",
      "https://mailserv.uni-tuebingen.de/",
      "file:///C:/Windows/win.ini",
    ]) {
      expect(await blocked(gate.text(get(url), null)), url).toBe("blocked-host");
      expect(await blocked(gate.download({ ...get(url), destination: "tmp/x" }, null)), url).toBe("blocked-host");
    }
    expect(hops).toEqual([]);
  });

  it("refuses a redirect to a foreign host without following it", async () => {
    const { gate, hops } = rig({ "GET ovidius.uni-tuebingen.de/ilias.php": redirect("https://boese.example.org/sammeln") });
    expect(await blocked(gate.text(get(`${ILIAS}/ilias.php`), null))).toBe("blocked-host");
    expect(await blocked(gate.download({ ...get(`${ILIAS}/ilias.php`), destination: "tmp/x" }, null))).toBe("blocked-host");
    expect(hostsReached(hops)).toEqual(["ovidius.uni-tuebingen.de", "ovidius.uni-tuebingen.de"]);
  });

  it("keeps each service to its own hosts: an ILIAS redirect to Alma is refused too", async () => {
    const { gate, hops } = rig({ "GET ovidius.uni-tuebingen.de/ilias.php": redirect("https://alma.uni-tuebingen.de/alma/pages/x.xhtml") });
    expect(await blocked(gate.text(get(`${ILIAS}/ilias.php`), null))).toBe("blocked-host");
    expect(hostsReached(hops)).toEqual(["ovidius.uni-tuebingen.de"]);
  });

  it("follows redirects within the service and answers with the final page", async () => {
    const { gate, hops } = rig({
      "GET ovidius.uni-tuebingen.de/goto.php": redirect(`${ILIAS}/ilias.php?baseClass=ilDashboardGUI`),
      "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
    });
    const page = await gate.text(get(`${ILIAS}/goto.php`), null);
    expect([page.status, page.url, page.body]).toEqual([200, `${ILIAS}/ilias.php?baseClass=ilDashboardGUI`, DASHBOARD]);
    expect(hops.map((hop) => hop.redirect)).toEqual(["manual", "manual"]);
  });

  it("tells the page each answer of the university as it arrives, for pages and files (its session learns the host answers)", async () => {
    const { gate } = rig({
      "GET ovidius.uni-tuebingen.de/goto.php": redirect(`${ILIAS}/ilias.php?baseClass=ilDashboardGUI`),
      "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
    });
    let told = 0;
    await gate.text(get(`${ILIAS}/goto.php`), null, () => void told++);
    expect(told).toBe(2);
    await gate.download({ ...get(`${ILIAS}/ilias.php`), destination: "tmp/x" }, null, () => void told++);
    expect(told).toBe(3);
  });
});

describe("the gate's other services: each request goes through its own service's session", () => {
  const ALMA = "https://alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml";
  const MENSA = "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/611";
  const WEBSITE = "https://uni-tuebingen.de/";

  it("reaches Alma, the Mensa and the university's website, each on its own host", async () => {
    const { gate, hops } = rig({
      "GET alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml": html("<html>Stundenplan</html>"),
      "GET www.my-stuwe.de/wp-json/mealplans/v1/canteens/611": html("[]"),
      "GET uni-tuebingen.de/": html("<html>Universität</html>"),
    });
    for (const [url, body] of [[ALMA, "<html>Stundenplan</html>"], [MENSA, "[]"], [WEBSITE, "<html>Universität</html>"]] as const) {
      const page = await gate.text(get(url), null);
      expect([page.status, page.body], url).toEqual([200, body]);
    }
    expect(hostsReached(hops)).toEqual(["alma.uni-tuebingen.de", "www.my-stuwe.de", "uni-tuebingen.de"]);
  });

  // The fake clock moves only when a throttle waits, so each service is timed in a rig of its own.
  for (const [url, route, gap] of [
    [ALMA, "GET alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml", 2000],
    [MENSA, "GET www.my-stuwe.de/wp-json/mealplans/v1/canteens/611", 1000],
  ] as const) {
    it(`holds ${new URL(url).host} to its own throttle: one request at a time, ${gap} ms apart`, async () => {
      const times: number[] = [];
      const box = rig({
        [route]: () => {
          times.push(box.clock.now());
          return html("<html></html>");
        },
      });
      await Promise.all([url, url, url].map((each) => box.gate.text(get(each), null)));
      expect(times.slice(1).map((time, index) => time - (times[index] as number))).toEqual([gap, gap]);
    });
  }

  it("refuses an Alma page's redirect to ILIAS: Alma's session knows only Alma's host", async () => {
    const { gate, hops } = rig({ "GET alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml": redirect(`${ILIAS}/ilias.php`) });
    expect(await blocked(gate.text(get(ALMA), null))).toBe("blocked-host");
    expect(hostsReached(hops)).toEqual(["alma.uni-tuebingen.de"]);
  });
});
