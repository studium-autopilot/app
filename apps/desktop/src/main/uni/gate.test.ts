import { describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import { DASHBOARD, ILIAS, get, html, redirect, rig, sessionVault } from "./testing/fakeUniversity";

const hostsReached = (hops: { url: string }[]) => hops.map((hop) => new URL(hop.url).host);

async function blocked(work: Promise<unknown>): Promise<string> {
  const error = await work.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(UniError);
  return (error as UniError).kind;
}

describe("uni gate session", () => {
  it("goes on in the ILIAS session of the last start, until the page clears ILIAS's cookies", async () => {
    const routes = {
      "GET ovidius.uni-tuebingen.de/ilias.php": { ...html(DASHBOARD), setCookie: "PHPSESSID=one; Path=/" },
    };
    const vault = sessionVault();
    const dashboard = get(`${ILIAS}/ilias.php`);
    const starts = [rig(routes, null, vault), rig(routes, null, vault), rig(routes, null, vault)] as const;
    await starts[0].gate.text(dashboard, null);
    await starts[1].gate.text(dashboard, null);
    expect(starts[1].hops[0]?.cookie).toBe("PHPSESSID=one");
    await starts[1].gate.clearCookies(["ovidius.uni-tuebingen.de"]);
    await starts[2].gate.text(dashboard, null);
    expect(starts[2].hops[0]?.cookie).toBe("");
  });
});

describe("uni gate host allowlist and throttling (rule 10)", () => {
  it("refuses non-allowlisted URLs and foreign/cross-service redirects before sending or following", async () => {
    const { gate, hops } = rig({});
    for (const url of [
      "https://boese.example.org/sammeln",
      "http://ovidius.uni-tuebingen.de/ilias3/",
      "https://ovidius.uni-tuebingen.de.boese.example.org/",
      "https://ovidius.uni-tuebingen.de@boese.example.org/",
      "https://ovidius.uni-tuebingen.de:8443/",
      "file:///C:/Windows/win.ini",
    ]) {
      expect(await blocked(gate.text(get(url), null)), url).toBe("blocked-host");
      expect(await blocked(gate.download({ ...get(url), destination: "tmp/x" }, null)), url).toBe("blocked-host");
    }
    expect(hops).toEqual([]);

    const foreign = rig({ "GET ovidius.uni-tuebingen.de/ilias.php": redirect("https://boese.example.org/sammeln") });
    expect(await blocked(foreign.gate.text(get(`${ILIAS}/ilias.php`), null))).toBe("blocked-host");
    expect(hostsReached(foreign.hops)).toEqual(["ovidius.uni-tuebingen.de"]);

    const cross = rig({
      "GET ovidius.uni-tuebingen.de/ilias.php": redirect("https://alma.uni-tuebingen.de/alma/pages/x.xhtml"),
    });
    expect(await blocked(cross.gate.text(get(`${ILIAS}/ilias.php`), null))).toBe("blocked-host");
    expect(hostsReached(cross.hops)).toEqual(["ovidius.uni-tuebingen.de"]);
  });

  it("sends no cookie with a request that wants none, and keeps none of its answer", async () => {
    const box = rig({
      "GET ovidius.uni-tuebingen.de/login.php": { body: "", setCookie: "PHPSESSID=visit; path=/" },
      "GET ovidius.uni-tuebingen.de/robots.txt": { body: "", setCookie: "PHPSESSID=other; path=/" },
    });
    await box.gate.text(get(`${ILIAS}/login.php`), null);
    await box.gate.text({ ...get(`${ILIAS}/robots.txt`), anonymous: true }, null);
    await box.gate.text(get(`${ILIAS}/login.php`), null);
    expect(box.hops.map((hop) => hop.cookie)).toEqual(["", "", "PHPSESSID=visit"]);
  });

  it("follows same-service redirects and enforces Alma's 2 s throttle", async () => {
    const ok = rig({
      "GET ovidius.uni-tuebingen.de/goto.php": redirect(`${ILIAS}/ilias.php?baseClass=ilDashboardGUI`),
      "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
    });
    const page = await ok.gate.text(get(`${ILIAS}/goto.php`), null);
    expect([page.status, page.url]).toEqual([200, `${ILIAS}/ilias.php?baseClass=ilDashboardGUI`]);

    const ALMA = "https://alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml";
    const times: number[] = [];
    const box = rig({
      "GET alma.uni-tuebingen.de/alma/pages/plan/individualTimetable.xhtml": () => (
        times.push(box.clock.now()),
        html("<html></html>")
      ),
    });
    await Promise.all([ALMA, ALMA, ALMA].map((u) => box.gate.text(get(u), null)));
    expect(times.slice(1).map((t, i) => t - times[i]!)).toEqual([2000, 2000]);
  });
});
