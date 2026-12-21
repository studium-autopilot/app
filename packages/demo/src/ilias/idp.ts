/** The university IdP's pages (Shibboleth), after `packages/uni/fixtures/ilias-login`: login form, rejection, SAML auto-post. */
import { ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { esc } from "./markup";

export const SSO_PATH = "/idp/profile/SAML2/Redirect/SSO";

function form(execution: string, error: string | null): string {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8" /><title>Shibboleth IdP</title></head>
<body><div class="wrapper"><div class="container"><main class="main">
<form action="${SSO_PATH}?execution=${execution}" class="column left" method="post">
${error ? `<section><p class="form-element form-error">${esc(error)}</p></section>` : ""}
<div class="form-login-element-wrapper"><input class="form-element form-field" id="username" name="j_username" type="text" value="">
<label class="label-login" for="username">Username</label></div>
<div class="form-login-element-wrapper"><input class="form-element form-field" id="password" name="j_password" type="password" value="">
<label class="label-login" for="password">Password</label></div>
<div class="form-element-wrapper"><input id="donotcache" name="donotcache" type="checkbox" value="1"><label for="donotcache">Don't Remember Login</label></div>
<div class="form-element-wrapper"><input id="_shib_idp_revokeConsent" name="_shib_idp_revokeConsent" type="checkbox" value="true">
<label for="_shib_idp_revokeConsent">Clear prior granting of permission for release of your information to this service.</label></div>
<div class="form-element-wrapper"><button class="form-element form-button" name="_eventId_proceed" type="submit">Login</button></div>
</form>
</main></div></div></body></html>`;
}

export const idpLoginPage = () => form("e1s1", null);
export const idpRejectedPage = () => form("e1s2", "The username or password you entered was incorrect.");

/** Character references in the action, as the IdP writes them. */
const encodedAction = `${ILIAS_ORIGIN}/Shibboleth.sso/SAML2/POST`.replace(
  /[:/=]/g,
  (c) => `&#x${c.charCodeAt(0).toString(16)};`,
);

export function samlPostPage(assertion: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8" /></head>
<body onload="document.forms[0].submit()">
<noscript><p><strong>Note:</strong> Since your browser does not support JavaScript, you must press the Continue button once to proceed.</p></noscript>
<form action="${encodedAction}" method="post"><div>
<input type="hidden" name="RelayState" value="ss&#x3a;mem&#x3a;0000000000000000000000000000000000000000000000000000000000de0000"/>
<input type="hidden" name="SAMLResponse" value="${esc(assertion)}"/>
</div><noscript><div><input type="submit" value="Continue"/></div></noscript></form>
</body></html>`;
}
