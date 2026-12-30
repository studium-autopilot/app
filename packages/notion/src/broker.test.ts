import { describe, expect, it } from "vitest";
import { readAccess, readReturn } from "./broker";

const TICKET = "t".repeat(80);
const CHALLENGE = "c".repeat(43);

describe("the way back from Notion", () => {
  it.each(["studiumautopilot://notion", "studiumautopilot:///notion", "/notion"])("reads %s", (link) => {
    expect(readReturn(`${link}?c=${CHALLENGE}&ticket=${TICKET}`)).toEqual({ challenge: CHALLENGE, ticket: TICKET });
    expect(readReturn(`${link}?c=${CHALLENGE}`)).toEqual({ challenge: CHALLENGE, ticket: null });
  });

  it.each([
    "studiumautopilot://notion",
    `studiumautopilot://notion?c=${CHALLENGE}&ticket=short`,
    `studiumautopilot://notion?ticket=${TICKET}`,
    `https://example.org/notion?c=${CHALLENGE}&ticket=${TICKET}`,
    `studiumautopilot://notion/x?c=${CHALLENGE}&ticket=${TICKET}`,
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
