import { expect, it } from "vitest";
import { helperProblems, manifestProblems } from "./storeCheck.mjs";
import { COM_SERVERS, HELPERS, extensionsXml, withPackageExtensions } from "./storeExtensions.mjs";

const problem = "the manifest's Extensions aren't exactly storeExtensions.mjs's";
const expected = { identity: {}, version: "2.0.0", backgroundColor: "#000000" };
const extensionProblems = (xml) => manifestProblems(xml, expected).filter((line) => line === problem);

it("lets the package start only the listed programs by themselves", () => {
  const ours = withPackageExtensions(
    `<Applications><Extensions>\n  ${extensionsXml()}\n</Extensions></Applications></Package>`,
  );
  expect(extensionProblems(ours)).toEqual([]);
  const startup = '<desktop:Extension Category="windows.startupTask" />';
  expect(extensionProblems(ours.replace("</Extensions>", `${startup}</Extensions>`))).toEqual([problem]);
  expect(extensionProblems(`${ours}<uap:Extensions>${startup}</uap:Extensions>`)).toEqual([problem]);
  expect(extensionProblems(ours.replace("InProcessServer", "Other"))).toEqual([problem]);
  expect(extensionProblems("")).toEqual([problem]);
});

it("misses a listed program that isn't packed", () => {
  const files = [...HELPERS.map(({ to }) => to), ...COM_SERVERS.map(({ executable }) => executable)];
  expect(helperProblems(files)).toEqual([]);
  expect(helperProblems(files.filter((file) => file !== "reminders.exe"))).toEqual(["app\\reminders.exe is missing"]);
});
