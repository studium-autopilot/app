package io.github.pdotwalt.studiumautopilot.notifications

import android.content.Context
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate

/**
 * How the app's notifications are built on top of expo's: a tap opens the page each is about ([tapIntent]), and the lock screen
 * shows each as an iPhone's does (Philip, 02.01.2027), since its words are made to be read there by anyone near the phone: kinds
 * and module codes, and titles only of the student's own entries and of central dates such as exams
 * (packages/core/src/sources/lockScreen.ts). Private, not public: a student who hides sensitive content on the lock screen gets
 * Android's "contents hidden" there instead. The notification says it itself: Android keeps a channel's lock-screen setting for
 * the student and ignores the one an app asks for.
 */
class LockScreenPresentation(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?,
  ): android.app.Notification {
    val built = super.createNotification(notification, notificationBehavior)
    built.visibility = android.app.Notification.VISIBILITY_PRIVATE
    tapIntent(context, notification)?.let { built.contentIntent = it }
    return built
  }
}
