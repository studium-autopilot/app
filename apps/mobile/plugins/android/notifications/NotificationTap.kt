package io.github.pdotwalt.studiumautopilot.notifications

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.notifications.notifications.model.Notification

/** The app's link scheme (app.config.ts `scheme`); withLockScreenNotifications.js refuses a config with another. */
const val APP_SCHEME = "studiumautopilot"

/**
 * What a tap on a notification opens: the link to the page it is about (`data.route`, services/notificationTarget.ts), as any
 * link from outside opens. The app's activity is `singleTask`, so a running app gets it as a new link and pushes the page over the
 * one the student was on (a half-written mail stays, Back returns to it), as iOS opens the app as it was; a stopped app starts with
 * it and opens it once its store is ready (app/+native-intent.tsx, R2-3), and expo-linking takes a link that reaches an activity
 * Android brings back after its process ended (`onNewIntent`). Never a cleared task: Android then recreated the activity inside the
 * running JavaScript, a second root beside the old one, whose teardown unbound the router and left a white screen. expo's own tap
 * events didn't reach the app's JavaScript when the tap started it. Null for a notification without a route, which keeps expo's
 * tap (the app opens as it was).
 */
fun tapIntent(context: Context, notification: Notification): PendingIntent? {
  val route = notification.notificationRequest?.content?.body?.optString("route").orEmpty()
  if (!route.startsWith("/") || route.startsWith("//")) return null
  val link = Intent(Intent.ACTION_VIEW, Uri.parse("$APP_SCHEME:/$route"))
    .setPackage(context.packageName)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  val requestCode = notification.notificationRequest?.identifier?.hashCode() ?: route.hashCode()
  return PendingIntent.getActivity(context, requestCode, link, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
}
