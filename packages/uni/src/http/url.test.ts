import { describe, expect, it } from "vitest";
import { SERVICE_HOSTS } from "../config";
import { encodeForm, isAllowedUrl, queryParam, resolveUrl, toRequestUrl } from "./url";

const I = "https://ovidius.uni-tuebingen.de";
const P = "https://idp.uni-tuebingen.de";
const AT = "@";

describe("resolveUrl", () => {
  it("keeps queries and fragments byte-exact", () => {
    const saml = `${P}/idp/profile/SAML2/Redirect/SSO?SAMLRequest=fZJdT%2bMwEEX%2Fi%2BX3&RelayState=ss%3Amem%3Ad41d&Signature=Ab%2b%2Fz%3D%3d+x`;
    expect(resolveUrl(saml, `${I}/shib_login.php`)).toBe(saml);
    const base = `${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`;
    expect(resolveUrl("/idp/x?a=%2b%2B+%20&b=%7e~'", base)).toBe(`${P}/idp/x?a=%2b%2B+%20&b=%7e~'`);
    expect(resolveUrl("SSO?execution=e1s2", base)).toBe(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s2`);
    expect(resolveUrl("/p?a=b c'\"", I)).toBe(`${I}/p?a=b c'"`);
  });

  it("resolves relative forms like RFC 3986", () => {
    expect(resolveUrl("../POST?x=../y", `${I}/Shibboleth.sso/SAML2/Artifact`)).toBe(`${I}/Shibboleth.sso/POST?x=../y`);
    expect(resolveUrl("./shib_login.php", `${I}/login.php?client_id=pr02&cmd=force_login`)).toBe(`${I}/shib_login.php`);
    expect(resolveUrl("//idp.uni-tuebingen.de/a?b=%2F", `${I}/x`)).toBe(`${P}/a?b=%2F`);
    expect(resolveUrl("?cmd=x%2By", `${I}/ilias.php?a=1`)).toBe(`${I}/ilias.php?cmd=x%2By`);
    expect(resolveUrl("#teil", `${I}/a?b=1#alt`)).toBe(`${I}/a?b=1#teil`);
    expect(resolveUrl("", `${I}/a?b=1#alt`)).toBe(`${I}/a?b=1`);
    expect(resolveUrl("/a/./b/../c?d=/../", I)).toBe(`${I}/a/c?d=/../`);
    expect(resolveUrl("x", I)).toBe(`${I}/x`);
    expect(resolveUrl("  /p  ", `${I}/q`)).toBe(`${I}/p`);
    expect(resolveUrl("x", "relative/base")).toBeNull();
  });
});

describe("isAllowedUrl", () => {
  const hosts = SERVICE_HOSTS.ilias;
  it("allows https on the service hosts, port 443 or none, any case", () => {
    expect(isAllowedUrl("https://OVIDIUS.uni-tuebingen.de/x", hosts)).toBe(true);
    expect(isAllowedUrl("https://idp.uni-tuebingen.de:443/x", hosts)).toBe(true);
  });
  it("blocks other hosts, schemes, ports and host tricks", () => {
    for (const url of ["https://evil.example/steal", "http://ovidius.uni-tuebingen.de/x", "https://ovidius.uni-tuebingen.de.evil.example/",
      `https://ovidius.uni-tuebingen.de${AT}evil.example/`, `https://evil.example\\${AT}ovidius.uni-tuebingen.de/`,
      "https://ovidius.uni-tuebingen.de\\.evil.example/", "https://ovidius.uni-tuebingen.de:8443/", "https://ovidius%2Euni-tuebingen.de/",
      "https://alma.uni-tuebingen.de/", "ftp://ovidius.uni-tuebingen.de/", "/relativ", " https://ovidius.uni-tuebingen.de/",
      "https://ovidius.uni-tuebingen.de:0443/", "https:///x"]) {
      expect(isAllowedUrl(url, hosts), url).toBe(false);
    }
  });
});

describe("encoding helpers", () => {
  it("encodes forms like browsers", () => {
    expect(encodeForm([["a", "x y"], ["b", "ä+&=/?"], ["c", "!'()*~-._"], ["k", "1"], ["k", "2"]]))
      .toBe("a=x+y&b=%C3%A4%2B%26%3D%2F%3F&c=%21%27%28%29*%7E-._&k=1&k=2");
    expect(encodeForm([])).toBe("");
  });
  it("percent-encodes only unsafe characters of the request URL and drops the fragment", () => {
    expect(toRequestUrl(`${I}/a b/ä?q=1 2&r=%2F#frag`)).toBe(`${I}/a%20b/%C3%A4?q=1%202&r=%2F`);
  });
  it("reads query parameters, decoded", () => {
    expect(queryParam(`${I}/calendar.php?client_id=pr02&token=a%2Bb&limited=1#x`, "token")).toBe("a+b");
    expect(queryParam("ilias.php?baseClass=ilObjPluginDispatchGUI&cmd=forward", "BASECLASS")).toBe("ilObjPluginDispatchGUI");
    expect(queryParam("ilias.php", "cmd")).toBeNull();
  });
});
