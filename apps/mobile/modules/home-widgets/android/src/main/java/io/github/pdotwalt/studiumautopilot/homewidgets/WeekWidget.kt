package io.github.pdotwalt.studiumautopilot.homewidgets

import android.content.Context
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/** "Woche": Monday to Friday as a grid of two-hour blocks (`WeekProps`, as `widgets/WeekWidget.tsx`). A tap opens Heute, where the week is. */
class WeekWidget : HomeWidget("week", R.string.home_widget_week, R.string.home_widget_week_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String) = Shown(WeekBody(props, colours), "/")
}

private val DAY_LABELS =
  listOf(R.id.home_widget_day1, R.id.home_widget_day2, R.id.home_widget_day3, R.id.home_widget_day4, R.id.home_widget_day5)

private fun JSONArray.objects() = List(length()) { getJSONObject(it) }

private class WeekBody(private val props: JSONObject, private val colours: JSONObject) : Body {
  private val text = colours.colour("text")
  private val muted = colours.colour("muted")

  override fun views(context: Context) = RemoteViews(context.packageName, R.layout.home_widget_week).apply {
    setInt(R.id.home_widget_page, "setColorFilter", colours.colour("card"))
    coloured(R.id.home_widget_heading, props.getString("heading"), text)
    coloured(R.id.home_widget_more, props.getString("weekLabel"), muted)
    val days = props.getJSONArray("days").objects()
    for ((id, day) in DAY_LABELS.zip(days)) {
      coloured(id, day.getString("label").styled(bold = true), if (day.getBoolean("today")) colours.colour("accentText") else muted)
    }
    val hours = props.getJSONArray("hours")
    if (hours.length() == 0) {
      addView(R.id.home_widget_days, sentence(context, props.getString("empty"), muted))
      return@apply
    }
    for (i in 0 until hours.length()) {
      val hour = RemoteViews(context.packageName, R.layout.home_widget_hour)
      hour.coloured(R.id.home_widget_hour, hours.getString(i), colours.colour("faint"))
      addView(R.id.home_widget_hours, hour)
    }
    for (day in days) addView(R.id.home_widget_days, column(context, day))
  }

  private fun column(context: Context, day: JSONObject) = RemoteViews(context.packageName, R.layout.home_widget_day).apply {
    setInt(R.id.home_widget_ground, "setColorFilter", colours.colour(if (day.getBoolean("today")) "today" else "card"))
    val blocks = day.getJSONArray("blocks")
    for (i in 0 until blocks.length()) {
      val cell = blocks.getJSONArray(i).optJSONObject(0)
      addView(
        R.id.home_widget_blocks,
        if (cell == null) RemoteViews(context.packageName, R.layout.home_widget_gap) else box(context, cell),
      )
    }
  }

  private fun box(context: Context, cell: JSONObject) = RemoteViews(context.packageName, R.layout.home_widget_box).apply {
    val swatch = colours.swatch(cell.getString("swatch"))
    val shared = cell.getBoolean("shared")
    val one = context.px(1.0)
    val frame = if (cell.getBoolean("outlined")) one else 0
    val edge = if (shared) one else 3 * one
    setInt(R.id.home_widget_edge, "setColorFilter", swatch.colour("edge"))
    setInt(R.id.home_widget_fill, "setColorFilter", swatch.colour("fill"))
    setViewPadding(R.id.home_widget_inset, edge, frame, frame, frame)
    setViewPadding(R.id.home_widget_lines, edge + one, 2 * one, one, 0)
    if (shared) {
      for (group in cell.getJSONArray("groups").objects()) addView(R.id.home_widget_lines, group(context, group))
      cell.getString("more").takeIf { it.isNotEmpty() }?.let { more ->
        val line = line(context, more.styled(bold = true), text)
        line.setContentDescription(R.id.home_widget_text, cell.getString("moreLabel"))
        addView(R.id.home_widget_lines, line)
      }
      return@apply
    }
    val flagged = cell.getBoolean("flagged")
    for (line in cell.getJSONArray("lines").objects()) {
      val colour = if (flagged || line.getString("tone") == "name") swatch.colour("text") else muted
      addView(R.id.home_widget_lines, line(context, line.styled(cell.getBoolean("struck")), colour))
    }
  }

  /** In a shared box: a changed module's name in the text colour and its note in the change's, else the other way round. */
  private fun group(context: Context, group: JSONObject) = RemoteViews(context.packageName, R.layout.home_widget_group).apply {
    val swatch = colours.swatch(group.getString("swatch"))
    val flagged = group.getBoolean("flagged")
    setInt(R.id.home_widget_bar, "setColorFilter", swatch.colour("edge"))
    for (line in group.getJSONArray("lines").objects()) {
      val colour = when (line.getString("tone")) {
        "name" -> if (flagged) text else swatch.colour("text")
        "note" -> if (flagged) swatch.colour("text") else text
        else -> muted
      }
      addView(R.id.home_widget_lines, line(context, line.styled(group.getBoolean("struck")), colour))
    }
  }

  private fun line(context: Context, text: CharSequence, colour: Int) =
    RemoteViews(context.packageName, R.layout.home_widget_line).apply { coloured(R.id.home_widget_text, text, colour) }

  /** A `WeekLine`: a name or a note stands out, a cancelled session's name is struck, and the room may follow on the same line. */
  private fun JSONObject.styled(struck: Boolean): CharSequence {
    val tone = getString("tone")
    val line = SpannableStringBuilder(getString("text").styled(bold = tone != "room", struck = struck && tone == "name"))
    val after = getString("after")
    if (after.isNotEmpty()) line.append(after, ForegroundColorSpan(muted), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    return line
  }
}

private fun String.styled(bold: Boolean, struck: Boolean = false): CharSequence = SpannableStringBuilder(this).also {
  if (bold) it.setSpan(StyleSpan(Typeface.BOLD), 0, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
  if (struck) it.setSpan(StrikethroughSpan(), 0, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
}
