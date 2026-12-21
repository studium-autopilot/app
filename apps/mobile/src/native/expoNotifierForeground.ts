/** How a notification shows while the app is open, the same on iOS and Android. */
import * as Notifications from "expo-notifications";

/** Call once at app start: a reminder that fires while the app is open shows as a banner too (quietly, no badge). */
export function showNotificationsInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}
