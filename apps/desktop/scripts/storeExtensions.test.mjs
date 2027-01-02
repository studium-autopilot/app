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

it("takes a widget's sizes for no permission of the app, and misses no permission", () => {
  const permissions = (more, inside = "") =>
    manifestProblems(
      withPackageExtensions(
        `<Capabilities><rescap:Capability Name="runFullTrust"/>${more}</Capabilities><Applications><Extensions>\n${extensionsXml()}${inside}</Extensions></Applications></Package>`,
      ),
      expected,
    ).filter((line) => line.startsWith("capabilities"));
  expect(permissions("")).toEqual([]);
  expect(permissions('<DeviceCapability Name="microphone"/>')).toHaveLength(1);
  expect(permissions("<Capability Name='internetClient'/>")).toHaveLength(1);
  expect(permissions("", '<Capability Name="internetClient"/>')).toHaveLength(1);
});

it("misses a listed program that isn't packed", () => {
  const files = [...HELPERS.map(({ to }) => to), ...COM_SERVERS.map(({ executable }) => executable)];
  expect(helperProblems(files)).toEqual([]);
  expect(helperProblems(files.filter((file) => file !== "reminders.exe"))).toEqual(["app\\reminders.exe is missing"]);
});
