/**
 * Web export and the Windows app: `AccessibilityInfo.announceForAccessibility`, which react-native-web leaves empty, as a polite
 * live region a screen reader (Narrator, NVDA) reads, hidden from sight. One region for the page, holding only the latest text:
 * it is emptied first and filled a moment later, so the same words said twice are read twice.
 */
const HIDDEN =
  "position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;";
const SETTLE_MS = 50;

let region = null;

export function announce(text, document = globalThis.document, later = globalThis.setTimeout) {
  if (!document?.body || typeof text !== "string") return;
  if (!region || !region.isConnected || region.ownerDocument !== document) {
    region = document.createElement("div");
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-atomic", "true");
    region.setAttribute("role", "status");
    region.setAttribute("style", HIDDEN);
    document.body.appendChild(region);
  }
  const target = region;
  target.textContent = "";
  later(() => {
    target.textContent = text;
  }, SETTLE_MS);
}
