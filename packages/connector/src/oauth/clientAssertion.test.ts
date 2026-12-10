import { describe, expect, it } from "vitest";
import { base64url } from "../bytes";
import { nodePlatform } from "../testing";
import { requestClient } from "./clientAssertion";
import { parseParams, type Params } from "./params";

const platform = nodePlatform();
const TYPE = encodeURIComponent("urn:ietf:params:oauth:client-assertion-type:jwt-bearer");
const assertion = (client: string) => `e30.${base64url(new TextEncoder().encode(JSON.stringify({ iss: client, sub: client })))}.c2ln`;
const form = (text: string) => parseParams(text) as Params;

describe("the client a token request names", () => {
  it("is the assertion's when client_id is absent or the same, and none when they differ", () => {
    expect(requestClient(platform, form(`client_assertion_type=${TYPE}&client_assertion=${assertion("b")}`))).toBe("b");
    expect(requestClient(platform, form(`client_id=b&client_assertion_type=${TYPE}&client_assertion=${assertion("b")}`))).toBe("b");
    expect(requestClient(platform, form(`client_id=a&client_assertion_type=${TYPE}&client_assertion=${assertion("b")}`))).toBeNull();
  });

  it("is none when client_id comes twice, with an assertion or without", () => {
    expect(requestClient(platform, form(`client_id=a&client_id=b&client_assertion_type=${TYPE}&client_assertion=${assertion("b")}`))).toBeNull();
    expect(requestClient(platform, form(`client_id=b&client_id=b&client_assertion_type=${TYPE}&client_assertion=${assertion("b")}`))).toBeNull();
    expect(requestClient(platform, form("client_id=a&client_id=a"))).toBeNull();
  });
});
