import { beforeEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ path: "/", params: {} as Record<string, string> }));
const calls: string[] = [];
vi.mock("react", () => ({
  useCallback: <T>(callback: T) => callback,
  useState: () => [0, () => calls.push("top")],
}));
vi.mock("expo-router", () => ({ usePathname: () => route.path, useGlobalSearchParams: () => route.params }));
vi.mock("../../runtime/navigation", () => ({
  openPage: (href: string) => calls.push(`open ${href}`),
  openAgain: (href: string, fromLink: boolean) => calls.push(`again ${href}${fromLink ? " from a link" : ""}`),
}));

import { useOpenFromMenu } from "./useOpenFromMenu";

const render = <T>(component: () => T) => component();

/** What a tap on the row of `href` does on the page at `path`. */
function tap(href: string, path: string, params: Record<string, string> = {}) {
  route.path = path;
  route.params = params;
  render(() => useOpenFromMenu()).open(href);
  return calls;
}

beforeEach(() => void (calls.length = 0));

describe("useOpenFromMenu", () => {
  it.each([
    ["B180", "/studium/B180"],
    ["EKW18-B 1", "/studium/EKW18-B%201"],
  ])("brings the open module %s to its top", (code, href) => {
    expect(tap(href, `/studium/${code}`)).toEqual(["top", `again ${href}`]);
  });

  it("opens another module, its code still encoded", () => {
    expect(tap("/studium/EKW18-B%201", "/studium/EKW18-B 2")).toEqual(["open /studium/EKW18-B%201"]);
  });

  it("says when a link opened the page", () => {
    expect(tap("/kontakte", "/kontakte", { von: "link" })).toEqual(["top", "again /kontakte from a link"]);
  });
});
