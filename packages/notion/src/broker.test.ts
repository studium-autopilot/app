import { describe, expect, it } from "vitest";
import { readAccess, readReturn } from "./broker";

const TICKET = "t".repeat(80);
const CHALLENGE = "c".repeat(43);

describe("the way back from Notion", () => {
  it.each(["studiumautopilot://notion", "studiumautopilot:///notion", "/notion"])("reads %s", (link) => {
    expect(readReturn(`${link}?ticket=${TICKET}&c=${CHALLENGE}`)).toEqual({
      kind: "ticket",
      ticket: TICKET,
      challenge: CHALLENGE,
    });
    expect(readReturn(`${link}?denied=1`)).toEqual({ kind: "denied", challenge: null });
    expect(readReturn(`${link}?denied=1&c=${"c".repeat(43)}`)).toEqual({ kind: "denied", challenge: "c".repeat(43) });
  });

  it.each([
    "studiumautopilot://notion",
    `studiumautopilot://notion?ticket=short&c=${CHALLENGE}`,
    `studiumautopilot://notion?ticket=${TICKET}`,
    `https://example.org/notion?ticket=${TICKET}&c=${CHALLENGE}`,
    `studiumautopilot://notion/x?ticket=${TICKET}&c=${CHALLENGE}`,
  ])("refuses %s", (link) => expect(readReturn(link)).toBeNull());

  it("takes only an access with a token that fits a header", () => {
    expect(readAccess({ accessToken: "ntn_1", refreshToken: "nrt_1", workspace: "Home", workspaceId: "1f-2" })).toEqual(
      {
        accessToken: "ntn_1",
        refreshToken: "nrt_1",
        workspace: "Home",
        workspaceId: "1f-2",
      },
    );
    expect(readAccess({ accessToken: "a\r\nb" })).toBeNull();
    expect(readAccess({ error: "x" })).toBeNull();
  });
});
