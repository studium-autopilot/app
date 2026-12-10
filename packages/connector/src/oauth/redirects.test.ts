import { describe, expect, it } from "vitest";
import { redirectKind } from "./redirects";

describe("a redirect a client may register", () => {
  it("has a port from 1 to 65535 written without leading zeros, or none", () => {
    for (const uri of ["https://app.example/cb", "https://app.example:1/cb", "https://app.example:65535/cb", "https://[2001:db8::1]:8443/cb"]) expect(redirectKind(uri), uri).toBe("web");
    for (const uri of ["http://127.0.0.1/cb", "http://localhost:53111/cb", "http://[::1]:9/cb"]) expect(redirectKind(uri), uri).toBe("loopback");
    const refused = ["https://app.example:0/cb", "https://app.example:65536/cb", "https://app.example:99999/cb", "https://app.example:08443/cb", "https://app.example:/cb", "http://127.0.0.1:0/cb", "http://localhost:/cb", "http://[::1]:65536/cb"];
    for (const uri of refused) expect(redirectKind(uri), uri).toBeNull();
  });

  it("names a host of whole DNS labels", () => {
    for (const uri of ["https://./cb", "https://a..b/cb", "https://.app.example/cb", "https://app.example./cb", "https://-app.example/cb", "https://app-.example/cb", "https://:443/cb"]) {
      expect(redirectKind(uri), uri).toBeNull();
    }
    expect(redirectKind("https://my-app.example.com/cb")).toBe("web");
  });
});
