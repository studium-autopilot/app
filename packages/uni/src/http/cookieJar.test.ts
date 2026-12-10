import { describe, expect, it } from "vitest";
import { createCookieJar, parseCookieDate, splitSetCookie } from "./cookieJar";

const NOW = Date.UTC(2026, 10, 9, 9, 0);

describe("cookie jar", () => {
  it("keeps host-only cookies to their host and paths to their path", () => {
    const jar = createCookieJar();
    jar.store("https://ovidius.uni-tuebingen.de/ilias.php", ["PHPSESSID=abc; Path=/; Secure; HttpOnly"], NOW);
    jar.store("https://idp.uni-tuebingen.de/idp/profile/SAML2", ["JSESSIONID=j1; Path=/idp"], NOW);
    expect(jar.header("https://ovidius.uni-tuebingen.de/goto.php", NOW)).toBe("PHPSESSID=abc");
    expect(jar.header("https://idp.uni-tuebingen.de/idp/x", NOW)).toBe("JSESSIONID=j1");
    expect(jar.header("https://idp.uni-tuebingen.de/other", NOW)).toBeNull();
    expect(jar.header("https://alma.uni-tuebingen.de/alma", NOW)).toBeNull();
  });

  it("sends a domain cookie to its service's hosts only, never accepts one for a foreign domain", () => {
    const jar = createCookieJar();
    jar.store("https://idp.uni-tuebingen.de/", ["shared=1; Domain=.uni-tuebingen.de; Path=/", "evil=1; Domain=example.org"], NOW);
    expect(jar.header("https://ovidius.uni-tuebingen.de/", NOW)).toBe("shared=1");
    // Alma and the website are other services: the IdP's domain cookie never reaches them.
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://example.org/", NOW)).toBeNull();
  });

  it("clears a service's domain cookies only with that service's hosts", () => {
    const jar = createCookieJar();
    jar.store("https://idp.uni-tuebingen.de/", ["ilias=1; Domain=uni-tuebingen.de; Path=/"], NOW);
    jar.store("https://alma.uni-tuebingen.de/", ["alma=1; Domain=uni-tuebingen.de; Path=/"], NOW);
    jar.clear(["alma.uni-tuebingen.de"]);
    expect(jar.header("https://ovidius.uni-tuebingen.de/", NOW)).toBe("ilias=1");
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBeNull();
  });

  it("keeps and sends cookies over https only, so a Secure cookie never goes out unencrypted", () => {
    const jar = createCookieJar();
    jar.store("https://ovidius.uni-tuebingen.de/", ["PHPSESSID=abc; Path=/; Secure"], NOW);
    jar.store("http://ovidius.uni-tuebingen.de/", ["plain=1; Path=/"], NOW);
    expect(jar.header("http://ovidius.uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://ovidius.uni-tuebingen.de/", NOW)).toBe("PHPSESSID=abc");
    // The loopback address may use http (local test servers), but never gets a Secure cookie.
    jar.store("http://127.0.0.1:8080/", ["local=1; Path=/", "s=1; Path=/; Secure"], NOW);
    jar.store("https://127.0.0.1:8443/", ["t=1; Path=/; Secure"], NOW);
    expect(jar.header("http://127.0.0.1:8080/", NOW)).toBe("local=1");
    // No host, no cookie: an unreadable URL neither keeps nor gets one.
    jar.store("not a url", ["x=1"], NOW);
    expect(jar.header("not a url", NOW)).toBeNull();
  });

  it("forgets expired and deleted cookies, and everything of cleared hosts", () => {
    const jar = createCookieJar();
    jar.store("https://alma.uni-tuebingen.de/", ["a=1", "b=2; Max-Age=60", "c=3; Expires=Wed, 21 Oct 2015 07:28:00 GMT"], NOW);
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBe("a=1; b=2");
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW + 61_000)).toBe("a=1");
    jar.store("https://alma.uni-tuebingen.de/", ["a=; Max-Age=0"], NOW);
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBe("b=2");
    jar.store("https://ovidius.uni-tuebingen.de/", ["s=1"], NOW);
    jar.clear(["alma.uni-tuebingen.de"]);
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://ovidius.uni-tuebingen.de/", NOW)).toBe("s=1");
  });

  it("splits the header iOS joins with commas, not inside Expires", () => {
    expect(splitSetCookie("a=1; Path=/, b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Secure, c=3")).toEqual([
      "a=1; Path=/",
      "b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Secure",
      "c=3",
    ]);
    expect(parseCookieDate("Wed, 21-Oct-26 07:28:00 GMT")).toBe(Date.UTC(2026, 9, 21, 7, 28, 0));
    expect(parseCookieDate("morgen")).toBeNull();
  });
});
