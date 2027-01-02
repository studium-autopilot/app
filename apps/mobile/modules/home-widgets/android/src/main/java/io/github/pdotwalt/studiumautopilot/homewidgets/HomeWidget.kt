package io.github.pdotwalt.studiumautopilot.homewidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.widget.RemoteViews
import org.json.JSONObject

private const val REDRAW = "io.github.pdotwalt.studiumautopilot.homewidgets.REDRAW"
private const val MINUTE_MS = 60_000L
/** A widget lower than the smallest iPhone's keeps narrower margins than the layouts' 16 dp, or its title finds no room. */
private const val LOW_DP = 148f
private const val LOW_MARGIN_DP = 12f
private const val APP_SCHEME = "studiumautopilot"

/**
 * When the alarm for a change at [next] is set. Without the permission for exact alarms Android may bring one late by three quarters
 * of the time it was set ahead (read from the alarms of Android 15 and 17, 02.01.2027): a widget would say "morgen" well after
 * midnight. So each alarm is set to be due by [next] at the latest, and one that comes sooner sets the one after it; only an alarm set
 * at most 90 seconds ahead is for the change itself, and comes at most about a minute late.
 */
internal fun alarmTime(now: Long, next: Long): Long {
  val left = next - now
  return if (left <= 3 * MINUTE_MS / 2) next else now + left * 4 / 7
}

/** A drawing in one colour scheme. */
internal interface Body {
  fun views(context: Context): RemoteViews
}

/** What a widget shows now, and the page a tap opens; without one the app opens as it was. */
internal class Shown(val body: Body, val route: String? = null)

/**
 * A home-screen widget that draws the entry that is due and moves on by itself: after each drawing it sets one alarm towards the
 * next entry ([alarmTime]). The alarm starts the app's process when it has ended, but never wakes the phone: due while the screen is
 * off, it comes with the next wake, before anyone looks. "While idle", because a phone with a PIN leaves its deep sleep only when it
 * is unlocked, and Android holds other alarms back until then. Alarms end with a restart; Android then asks every placed widget for
 * a drawing.
 */
abstract class HomeWidget internal constructor(private val name: String, private val title: Int, private val none: Int) : AppWidgetProvider() {
  internal abstract fun show(props: JSONObject, colours: JSONObject, title: String): Shown

  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      REDRAW, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> redraw(context)
      else -> super.onReceive(context, intent)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = redraw(context)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = redraw(context)

  override fun onDisabled(context: Context) = alarms(context).cancel(alarm(context))

  fun redraw(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val ids = placed(context, manager)
    if (ids.isEmpty()) return
    val entries = Entries.read(context)
    val now = System.currentTimeMillis()
    for (id in ids) {
      val drawn = sizes(manager.getAppWidgetOptions(id)).associateWith { draw(context, entries, it, now) }
      manager.updateAppWidget(id, forSizes(drawn))
    }
    val next = entries?.nextChange(name, now)
    if (next == null) alarms(context).cancel(alarm(context))
    else alarms(context).setAndAllowWhileIdle(AlarmManager.RTC, alarmTime(now, next), alarm(context))
  }

  /** The sizes of the placed widgets in dp, upright and turned. */
  fun placedSizes(context: Context): List<SizeF> {
    val manager = AppWidgetManager.getInstance(context)
    return placed(context, manager).flatMap { sizes(manager.getAppWidgetOptions(it)) }.distinct()
  }

  private fun draw(context: Context, entries: Entries?, size: SizeF, now: Long): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.home_widget_root)
    val props = entries?.timeline(name, size)?.at(now)
    val title = context.getString(title)
    var route: String? = null
    for ((scheme, slot) in listOf("light" to R.id.home_widget_light, "dark" to R.id.home_widget_dark)) {
      val body = if (entries == null) {
        SmallBody.unset(title, context.getString(none), scheme)
      } else {
        val colours = entries.colours(scheme)
        val shown = props?.let { show(it, colours, title) } ?: Shown(SmallBody.message(title, entries.outdated, colours))
        route = shown.route
        shown.body
      }
      // Android draws over the widget it has: without this, each drawing would lie on the one before.
      views.removeAllViews(slot)
      val drawn = body.views(context)
      if (size.height < LOW_DP) {
        val margin = Math.round(LOW_MARGIN_DP * context.resources.displayMetrics.density)
        drawn.setViewPadding(R.id.home_widget_content, margin, margin, margin, margin)
      }
      views.addView(slot, drawn)
    }
    views.setOnClickPendingIntent(android.R.id.background, tap(context, route))
    return views
  }

  private fun placed(context: Context, manager: AppWidgetManager): IntArray =
    manager.getAppWidgetIds(ComponentName(context, javaClass))

  private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun alarm(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context,
    0,
    Intent(context, javaClass).setAction(REDRAW),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )
}

/** As a tapped notification (plugins/android/notifications/NotificationTap.kt): the page's link, or the app as it was. */
internal fun tap(context: Context, route: String?): PendingIntent {
  val intent = if (route != null) {
    Intent(Intent.ACTION_VIEW, Uri.parse("$APP_SCHEME:/$route")).setPackage(context.packageName)
  } else {
    context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent().setPackage(context.packageName)
  }
  intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
}

/** The sizes the launcher gives a widget, upright first. */
private fun sizes(options: Bundle): List<SizeF> {
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    @Suppress("DEPRECATION")
    val named = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES)
    if (!named.isNullOrEmpty()) return named.distinct()
  }
  fun dp(key: String) = options.getInt(key).toFloat()
  return listOf(
    SizeF(dp(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), dp(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)),
    SizeF(dp(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), dp(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)),
  ).distinct()
}

/** One drawing per size: Android picks the one for the size it shows, before version 12 by how the screen is held. */
private fun forSizes(drawn: Map<SizeF, RemoteViews>): RemoteViews = when {
  drawn.size == 1 -> drawn.values.first()
  Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> RemoteViews(drawn)
  else -> RemoteViews(drawn.values.last(), drawn.values.first())
}
