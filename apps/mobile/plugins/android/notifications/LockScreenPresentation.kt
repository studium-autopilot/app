package io.github.pdotwalt.studiumautopilot.notifications

import android.content.Context
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate

/**
 * How the app's notifications are built on top of expo's: a tap opens the page each is about ([tapIntent]), and no notification
 * shows on a secure lock screen at all (rule 10), whatever the student chose for sensitive content there. A private notification
 * with a neutral public version would not do: Android's default lock-screen setting shows every notification whole, so the
 * public version would only count when the student hides sensitive content. Secret hides it under every setting; after unlock
 * the shade shows it whole, as iOS shows its previews only when unlocked by default. The notification's own visibility decides:
 * Android keeps a channel's lock-screen setting for the student and ignores the one an app asks for (expoNotifier.android.ts).
 */
class LockScreenPresentation(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?,
  ): android.app.Notification {
    val built = super.createNotification(notification, notificationBehavior)
    built.visibility = android.app.Notification.VISIBILITY_SECRET
    tapIntent(context, notification)?.let { built.contentIntent = it }
    return built
  }
}
