/**
 * The pages of approving a sign-in in the app (docs/connector.md). The wait page asks again until the app
 * answered (by the page script, `pageScript.ts`, or a meta refresh without it): on a computer it shows the QR code a phone's camera
 * opens in the app, with a button for the app on that computer if it runs Windows, on a phone the button that opens the app again should it not have opened (CSS tells them apart by the
 * pointer: a touch screen gets the button, a mouse the code), and the way back to the code form. Few words: the page says what
 * it waits for and nothing the student already did (Philip, 11.12.). The other page is the app's link opened in a browser rather
 * than the app: what asks, and the button that opens the app.
 */
import type { HttpResponse, PageView } from "@studium-autopilot/connector";
import { asking, esc, html, ownPage, respond } from "./pageFrame";
import { qrSvg } from "./qrSvg";

type ApprovalView = Extract<PageView, { kind: "approval-wait" | "approval-open" }>;

function wait(view: Extract<PageView, { kind: "approval-wait" }>): HttpResponse {
  const here = view.windows ? `<a class="button secondary" href="${esc(view.open)}">In der Windows-App öffnen</a>` : "";
  const body =
    asking(view.client, view.redirectHost) +
    `<div class="computer">${qrSvg(view.link, "QR-Code zum Bestätigen in der App")}<p>Scanne den Code mit deinem Handy und bestätige in der App.</p>${here}</div>` +
    `<p class="waiting" role="status" data-wait="${esc(view.wait)}" data-refresh="${view.refresh}">Wartet auf deine Bestätigung in der App</p>` +
    `<div class="phone"><a class="button secondary" href="${esc(view.open)}">App öffnen</a></div>` +
    `<form method="post" action="/authorize"><input type="hidden" name="session" value="${esc(view.session)}">` +
    `<button type="submit" class="plain">Stattdessen Code eingeben</button></form>` +
    ownPage(view.client);
  const reload = `<noscript><meta http-equiv="refresh" content="${view.refresh};url=${esc(view.wait)}"></noscript>`;
  return respond(200, html("In der App bestätigen – Studium Autopilot", body, reload), view.formAction);
}

function open(view: Extract<PageView, { kind: "approval-open" }>): HttpResponse {
  const body =
    asking(view.client, view.redirectHost) +
    `<p>Diese Anmeldung bestätigst du in der App Studium Autopilot.</p>` +
    `<a class="button" href="${esc(view.open)}">In der App öffnen</a>` +
    `<p class="hint">Ist die App nicht auf diesem Gerät? Dann gib im Browser, der die Anmeldung zeigt, stattdessen den Code aus der App ein.</p>`;
  return respond(200, html("In der App bestätigen – Studium Autopilot", body));
}

export const approvalPage = (view: ApprovalView): HttpResponse =>
  view.kind === "approval-wait" ? wait(view) : open(view);
