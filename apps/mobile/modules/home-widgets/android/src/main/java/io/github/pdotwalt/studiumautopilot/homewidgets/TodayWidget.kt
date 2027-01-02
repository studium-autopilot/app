package io.github.pdotwalt.studiumautopilot.homewidgets

import android.content.Context
import android.text.SpannableString
import android.text.style.StrikethroughSpan
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * "Heute": today's sessions that haven't ended, or the next teaching day's, beside the "Nächste Frist" tile (`TodayProps`, as
 * `widgets/TodayWidget.tsx`). A tap opens Heute, one on the tile its deadline.
 */
class TodayWidget : HomeWidget("today", R.string.home_widget_today, R.string.home_widget_today_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String) = Shown(TodayBody(props, colours), "/")
}

private class TodayBody(private val props: JSONObject, private val colours: JSONObject) : Body {
  private val text = colours.colour("text")
  private val muted = colours.colour("muted")

  override fun views(context: Context) = RemoteViews(context.packageName, R.layout.home_widget_today).apply {
    setInt(R.id.home_widget_page, "setColorFilter", colours.colour("card"))
    coloured(R.id.home_widget_heading, props.getString("heading"), muted)
    coloured(R.id.home_widget_more, props.getString("more"), muted)
    val sessions = props.getJSONArray("sessions")
    for (i in 0 until sessions.length()) addView(R.id.home_widget_rows, row(context, sessions.getJSONObject(i)))
    if (sessions.length() == 0) addView(R.id.home_widget_rows, sentence(context, props.getString("empty"), muted))
    tile(context)
  }

  private fun row(context: Context, row: JSONObject) = RemoteViews(context.packageName, R.layout.home_widget_row).apply {
    val swatch = colours.swatch(row.getString("swatch"))
    setViewPadding(R.id.home_widget_row, 0, context.px(props.getDouble("rowGap")), 0, 0)
    setInt(R.id.home_widget_bar, "setColorFilter", swatch.colour("edge"))
    coloured(R.id.home_widget_time, row.getString("time"), text)
    coloured(R.id.home_widget_detail, row.getString("detail"), if (row.getBoolean("flagged")) swatch.colour("text") else muted)
    val module = SpannableString(row.getString("title"))
    if (row.getBoolean("struck")) module.setSpan(StrikethroughSpan(), 0, module.length, 0)
    coloured(R.id.home_widget_module, module, muted)
  }

  private fun RemoteViews.tile(context: Context) {
    val deadline = props.getJSONArray("deadline").optJSONObject(0)
    if (deadline == null) {
      val quiet = colours.swatch("quiet").colour("fill")
      SmallBody.message(context.getString(R.string.home_widget_next), props.getString("noDeadline"), colours, quiet).fill(context, this)
      return
    }
    dueBody(deadline, colours).fill(context, this)
    setOnClickPendingIntent(R.id.home_widget_tile, tap(context, deadline.getString("route")))
  }
}

internal fun RemoteViews.coloured(id: Int, text: CharSequence, colour: Int) {
  setViewVisibility(id, View.VISIBLE)
  setTextViewText(id, text)
  setTextColor(id, colour)
}

/** What stands in the place of sessions where there are none. */
internal fun sentence(context: Context, text: String, colour: Int) =
  RemoteViews(context.packageName, R.layout.home_widget_sentence).apply { coloured(R.id.home_widget_sentence, text, colour) }

internal fun JSONObject.swatch(key: String): JSONObject = getJSONObject("swatches").getJSONObject(key)

internal fun Context.px(dp: Double): Int = Math.round(dp * resources.displayMetrics.density).toInt()
