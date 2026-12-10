package io.github.pdotwalt.studiumautopilot.notifications

import android.content.Context
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.PresentationDelegate

/**
 * expo-notifications' receiver, presenting through [LockScreenPresentation]. The app's manifest declares it in place of expo's
 * (withLockScreenNotifications.js): expo sends every scheduling, alarm and boot intent to whichever receiver of the app answers
 * its action, and keeps the rest (alarms, the reboot, taps) as it is.
 */
class LockScreenNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate = LockScreenPresentation(context)
}
