import { describe, expect, it } from "vitest";
import page from "../../fixtures/alma/degrees.html?raw";
import anonymous from "../../fixtures/alma/start-anonymous.html?raw";
import otherTab from "../../fixtures/alma/study-service.html?raw";
import { parseHtml } from "../html/tree";
import { decodeForm, html } from "../http/fakeTransport";
import { degreesTabRequest, readDegrees } from "./degrees";
import { fakeAlma, logouts, posts, STUDY_PATH } from "./fakeAlma";

const URL = "https://alma.uni-tuebingen.de/alma/pages/cm/stu/studyService/start.xhtml";
const read = (html: string) => readDegrees(parseHtml(html));
const BLOCK = page.slice(
  page.indexOf('<div id="studyserviceForm:stgStudent:0:'),
  page.indexOf('<input type="hidden" name="studyserviceForm_SUBMIT"'),
);
const ROW = /<tbody>([\s\S]*)<\/tbody>/.exec(BLOCK)?.[1] ?? "";

describe("Alma's tab Meine Studiengänge", () => {
  it("reads the degree's heading and the subject's four cells", () => {
    expect(read(page)).toEqual({
      kind: "ok",
      value: [
        {
          heading: "Bachelor - Erststudium",
          subjects: [{ name: "International Economics", mark: "Hauptfach", poYear: 2023, semester: 3 }],
        },
      ],
      signature: expect.stringMatching(/;degrees=1;subjects=1$/),
    });
  });

  it("lets nothing else of the page out: no name, number, birth data or nationality", () => {
    for (const html of [page, otherTab]) {
      const all = JSON.stringify([read(html), degreesTabRequest(parseHtml(html), URL)]);
      expect(all).not.toMatch(/Muster|0000000|1900/);
    }
  });

  it("reads several subjects of one degree, and several degrees apart", () => {
    const minor = ROW.replace("International Economics", "Soziologie")
      .replace("Hauptfach", "Nebenfach")
      .replace(">3,0<", ">1,0<");
    const two = read(page.replace(ROW, ROW + minor));
    expect(two).toMatchObject({
      value: [
        {
          subjects: [
            { mark: "Hauptfach", semester: 3 },
            { name: "Soziologie", mark: "Nebenfach", semester: 1 },
          ],
        },
      ],
    });
    const second = BLOCK.replaceAll("stgStudent:0:", "stgStudent:1:").replaceAll("Bachelor", "Master");
    expect(read(page.replace(BLOCK, BLOCK + second))).toMatchObject({
      value: [{ heading: "Bachelor - Erststudium" }, { heading: "Master - Erststudium" }],
    });
  });

  it("finds a cell wherever its column stands, and leaves out what a cell doesn't say", () => {
    const cells = ROW.match(/<td>.*<\/td>/g) ?? [];
    expect(read(page.replace(cells.join("\n        "), [...cells].reverse().join("\n        ")))).toEqual(read(page));
    const odd = page.replace("Prüfungsordnungsversion 2023", "auslaufend").replace(">3,0<", ">2,5<");
    expect(read(odd)).toMatchObject({ value: [{ subjects: [{ poYear: null, semester: null }] }] });
  });

  it("knows no page it can't read whole: another tab, no login, a subject outside a degree or without a name", () => {
    expect(read(otherTab).kind).toBe("unknown");
    expect(read(anonymous).kind).toBe("login");
    expect(read(page.replace("fieldsetDegreeProgram_1", "fieldset")).kind).toBe("unknown");
    expect(read(page.replace("International Economics", " ")).kind).toBe("unknown");
  });

  it("opens the tab only by its own button, in a POST to this page", () => {
    const request = (html: string) => degreesTabRequest(parseHtml(html), URL);
    expect(request(otherTab)).toMatchObject({ url: `${URL}?_flowId=studyservice-flow&_flowExecutionKey=e1s1` });
    expect(request(otherTab.replace("stgStudent_TabBtn", "other_TabBtn"))).toBeNull();
    expect(request(otherTab.replace('method="post"', 'method="get"'))).toBeNull();
    expect(request(otherTab.replace("alma.uni-tuebingen.de:443", "alma.example.org"))).toBeNull();
    expect(request(otherTab.replace("/studyService/start", "/studyService/save"))).toBeNull();
  });
});

describe("an Alma run for the degrees", () => {
  it("opens the tab Meine Studiengänge with the page's hidden fields and that tab's button alone, then logs out", async () => {
    const { alma, log, transport } = fakeAlma();
    expect(await alma.degrees()).toMatchObject({
      kind: "ok",
      value: [{ heading: "Bachelor - Erststudium", subjects: [{ name: "International Economics", poYear: 2023 }] }],
    });
    const study = log.filter((r) => r.url.includes("studyService"));
    expect(study.map((r) => r.method)).toEqual(["GET", "POST", "GET"]);
    expect([...decodeForm(study[1]?.body ?? "")]).toEqual([
      ["activePageElementId", ""],
      ["studyserviceForm_SUBMIT", "1"],
      ["jakarta.faces.ViewState", "e1s1"],
      ["studyserviceForm:content.2", ""],
    ]);
    expect([posts(log).length, logouts(log).length, transport.cleared]).toEqual([1, 1, 1]);
  });

  it("sends no form where Alma opens on the tab already, and never a second one", async () => {
    const open = fakeAlma({ studyPage: page });
    expect((await open.alma.degrees()).kind).toBe("ok");
    const stuck = fakeAlma({ tabReply: html(otherTab) });
    expect((await stuck.alma.degrees()).kind).toBe("unknown");
    const sent = [open, stuck].map(({ log }) => log.filter((r) => r.method === "POST" && r.url.includes(STUDY_PATH)));
    expect(sent.map((one) => one.length)).toEqual([0, 1]);
    expect(logouts(stuck.log)).toHaveLength(1);
  });

  it("sends the tab's form nowhere but to that page, and stops when Alma brakes", async () => {
    for (const target of [
      "https://alma.example.org/alma/pages/cm/stu/studyService/start.xhtml",
      "https://alma.uni-tuebingen.de/alma/rds",
    ]) {
      const studyPage = otherTab.replace(/https:\/\/alma\.uni-tuebingen\.de:443[^"?]*/, target);
      const { alma, log } = fakeAlma({ studyPage });
      expect((await alma.degrees()).kind, target).toBe("unknown");
      expect(log.filter((r) => r.method === "POST")).toHaveLength(1);
    }
    const braked = fakeAlma({ tabReply: { status: 429, body: "" } });
    expect(await braked.alma.degrees()).toMatchObject({ kind: "unavailable", status: 429 });
    expect(logouts(braked.log)).toHaveLength(1);
  });
});
