/**
 * Web harness and the Windows app: what Escape does to an open overlay (the ≡ sheet, a popover). A menu open inside it closes
 * first (its own listener); otherwise the key is kept from the page and react-native-web's Modal behind (one Escape closes one
 * layer) and its release closes the overlay. In a narrow window the ≡ sheet covered the page with no way out but a click on ≡.
 */
export function overlayKey(event, menusOpen) {
  if (event.key !== "Escape" || menusOpen > 0) return "ignore";
  return event.type === "keyup" ? "close" : "swallow";
}

/** How many menus are open now: an overlay leaves Escape to them. */
export const openMenus = { count: 0 };
