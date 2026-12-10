import { describe, expect, it } from "vitest";
import idpForm from "../../fixtures/ilias-login/idp-form.html?raw";
import iliasLogin from "../../fixtures/ilias-login/ilias-login.html?raw";
import samlPost from "../../fixtures/ilias-login/saml-post.html?raw";
import idpLogin from "../../fixtures/ilias-pages/idp-login.html?raw";
import { readForms } from "./forms";
import { parseHtml } from "./tree";

const I = "https://ovidius.uni-tuebingen.de";
const P = "https://idp.uni-tuebingen.de";
const forms = (html: string, url: string) => readForms(parseHtml(html), url);

describe("readForms", () => {
  it("reads the saved ILIAS login page", () => {
    const base = `${I}/login.php?client_id=pr02&cmd=force_login&lang=de`;
    const all = forms(iliasLogin, base);
    expect(all).toHaveLength(3);
    const login = all.find((f) => f.name === "formlogin");
    expect(login).toMatchObject({ action: `${I}/shib_login.php`, method: "POST", fields: [["sendLogin", "1"]], names: ["sendLogin"] });
    for (const dialog of all.filter((f) => f !== login)) expect([dialog.action, dialog.method]).toEqual([base, "GET"]);
  });

  it("reads the IdP form without password or unchecked boxes", () => {
    const base = `${P}/idp/profile/SAML2/Redirect/SSO?execution=TEST-e1s1`;
    const [form] = forms(idpForm, base);
    expect(form?.action).toBe(base);
    expect(form?.method).toBe("POST");
    expect(form?.names).toEqual(["j_username", "j_password", "donotcache", "_shib_idp_revokeConsent", "_eventId_proceed"]);
    expect(form?.fields).toEqual([["j_username", ""]]);
    expect(form?.buttons).toEqual([{ name: "_eventId_proceed", value: "", type: "submit" }]);
    expect(forms(idpLogin, base)[0]?.action).toBe(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`);
  });

  it("decodes numeric references in the SAML form", () => {
    const [form] = forms(samlPost, `${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s2`);
    expect(form?.action).toBe(`${I}/Shibboleth.sso/SAML2/POST`);
    expect(form?.fields).toEqual([["RelayState", "cookie:1700000000_TEST"], ["SAMLResponse", "VEVTVC1TQU1MLVBMQVRaSEFMVEVS+/dGVzdA=="]]);
    expect(form?.buttons).toEqual([]);
  });

  it("handles multi-line tags, quotes, boxes, nesting, form= and <base>", () => {
    const html = `<html><head><base href="https://ovidius.uni-tuebingen.de/basis/"></head><body>
<script>var s = "<form action='/falsch'><input name=falsch>";</script>
<!-- <form action="/kommentar"><input name="kommentar"></form> -->
<p>1 < 2</p>
<FORM
  ACTION='ziel.php?a=1&amp;b=&#x32;'
  Method=post id="f1">
  <input type=hidden name=einfach value=a&amp;b>
  <input
     type="hidden"
     name="mehr&#x2d;zeilig"
     value='x&#39;y&quot;z'
  />
  <input type="text" name="leer">
  <input type="checkbox" name="an" checked>
  <input type="checkbox" name="aus" value="1">
  <input type="radio" name="wahl" value="a">
  <input type="radio" name="wahl" value="b" checked>
  <input type="hidden" name="gesperrt" value="1" disabled>
  <input type="password" name="geheimfeld" value="nie">
  <input type="file" name="datei">
  <select name="auswahl"><option value="1" selected>1</option></select>
  <textarea name="text"><input name="im-text"></textarea>
  <form action="/verschachtelt"><input type="hidden" name="innen" value="1">
  <button name="los" value="ja">Los</button>
  <button type="button" name="nur-knopf">x</button>
  <input type="submit" name="senden" value="Senden">
</form>
<input type="hidden" name="draussen" form="f1" value="2">
<input type="hidden" name="niemand" value="3">
<form><input name="q" value="suche"></form>
</body></html>`;
    const base = `${I}/seite.php?ref_id=1`;
    const [first, second] = forms(html, base);
    expect(first?.action).toBe(`${I}/basis/ziel.php?a=1&b=2`);
    expect(first?.method).toBe("POST");
    expect(first?.id).toBe("f1");
    expect(first?.fields).toEqual([["einfach", "a&b"], ["mehr-zeilig", "x'y\"z"], ["leer", ""], ["an", "on"], ["wahl", "b"],
      ["auswahl", "1"], ["text", '<input name="im-text">'], ["innen", "1"], ["draussen", "2"]]);
    expect(first?.names).toEqual(["einfach", "mehr-zeilig", "leer", "an", "aus", "wahl", "gesperrt", "geheimfeld", "datei", "auswahl",
      "text", "innen", "los", "nur-knopf", "senden", "draussen"]);
    expect(first?.buttons).toEqual([{ name: "los", value: "ja", type: "submit" }, { name: "senden", value: "Senden", type: "submit" }]);
    expect(second?.action).toBe(base);
    expect(second?.fields).toEqual([["q", "suche"]]);
    expect(forms("", base)).toEqual([]);
  });

  it("reads selects (selected, else first option) and decodes textarea text", () => {
    const [form] = forms('<form><select name="a"><option value="1">x</option><option value="2" selected>y</option></select>' +
      '<select name="b"><option>erste</option><option>zweite</option></select><textarea name="t">A &amp; B</textarea></form>', P);
    expect(form?.fields).toEqual([["a", "2"], ["b", "erste"], ["t", "A & B"]]);
    expect(form?.method).toBe("GET");
  });
});
