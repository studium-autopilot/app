/**
 * Whether a `Sheet` has just gone, for its `onDismissed`: React Native's `Modal.onDismiss` fires on iOS only, so on Android and the
 * web (the Windows app) the sheet calls it itself once `visible` turns from true to false. A route a sheet opens waits for it,
 * and without this it never opened there.
 */
export function dismissedByHand(platform: string, wasVisible: boolean, visible: boolean): boolean {
  return platform !== "ios" && wasVisible && !visible;
}

