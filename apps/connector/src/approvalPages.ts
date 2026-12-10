/**
 * The pages of approving a sign-in in the app (docs/connector.md › Approving in the app). The wait page reloads itself until the
 * app answered (the page has no script): on a computer it shows the QR code a phone's camera opens in the app, on a phone the
 * button that opens the app on this device (CSS tells them apart by the pointer: a touch screen gets the button, a mouse the
 * code), and the way back to the code form. The other page is the app's link opened in a browser rather than the app: what asks,
 * and the button that opens the app.
 */
import type { HttpResponse, PageView } from "@studium-autopilot/connector";
import { asking, clientName, esc, html, ownPage, respond } from "./pageFrame";
import { qrSvg } from "./qrSvg";

type ApprovalView = Extract<PageView, { kind: "approval-wait" | "approval-open" }>;

function wait(view: Extract<PageView, { kind: "approval-wait" }>): HttpResponse {
  const who = view.client.kind === "web" ? clientName(view.client).name : "das Programm";
  const body =
    asking(view.client, view.redirectHost) +
    `<div class="phone"><p>Öffne die App und bestätige dort, dass du ${esc(who)} verbinden willst. Danach geht es hier von selbst weiter.</p>` +
    `<a class="button" href="${esc(view.open)}">App öffnen</a></div>` +
    `<div class="computer">${qrSvg(view.link, "QR-Code zum Bestätigen in der App")}` +
    `<p>Scanne den Code mit der Kamera deines Handys und bestätige in der App, dass du ${esc(who)} verbinden willst. Danach geht es hier von selbst weiter.</p></div>` +
    `<p class="waiting" role="status">Wartet auf deine Antwort in der App</p>` +
    `<form method="post" action="/authorize"><input type="hidden" name="session" value="${esc(view.session)}">` +
    `<button type="submit" class="plain">Stattdessen Code eingeben</button></form>` +
    ownPage(view.client);
  const reload = `<meta http-equiv="refresh" content="${view.refresh};url=${esc(view.wait)}">`;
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

export const approvalPage = (view: ApprovalView): HttpResponse => (view.kind === "approval-wait" ? wait(view) : open(view));
