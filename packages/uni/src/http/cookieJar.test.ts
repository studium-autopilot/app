import { describe, expect, it } from "vitest";
import { createCookieJar, splitSetCookie } from "./cookieJar";

const NOW = Date.UTC(2026, 10, 9, 9, 0);

describe("cookie jar", () => {
  it("isolates cookies by host, path and service domain, and enforces https", () => {
    const jar = createCookieJar();
    jar.store("https://ovidius.uni-tuebingen.de/ilias.php", ["PHPSESSID=abc; Path=/; Secure"], NOW);
    jar.store(
      "https://idp.uni-tuebingen.de/",
      ["shared=1; Domain=.uni-tuebingen.de; Path=/", "evil=1; Domain=example.org"],
      NOW,
    );
    jar.store("http://ovidius.uni-tuebingen.de/", ["plain=1; Path=/"], NOW);
    expect(jar.header("https://ovidius.uni-tuebingen.de/goto.php", NOW)).toBe("PHPSESSID=abc; shared=1");
    expect(jar.header("http://ovidius.uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBeNull();
    expect(jar.header("https://example.org/", NOW)).toBeNull();
  });

  it("drops expired and cleared cookies and splits comma-joined Set-Cookie headers", () => {
    const jar = createCookieJar();
    jar.store(
      "https://alma.uni-tuebingen.de/",
      ["a=1", "b=2; Max-Age=60", "c=3; Expires=Wed, 21 Oct 2015 07:28:00 GMT"],
      NOW,
    );
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW + 61_000)).toBe("a=1");
    jar.clear(["alma.uni-tuebingen.de"]);
    expect(jar.header("https://alma.uni-tuebingen.de/", NOW)).toBeNull();
    expect(splitSetCookie("a=1; Path=/, b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Secure")).toEqual([
      "a=1; Path=/",
      "b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Secure",
    ]);
  });
});
