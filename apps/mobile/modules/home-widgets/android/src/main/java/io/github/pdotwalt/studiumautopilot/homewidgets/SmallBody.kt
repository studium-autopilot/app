package io.github.pdotwalt.studiumautopilot.homewidgets

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.text.SpannableString
import android.text.style.StyleSpan
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

internal class Line(val text: String, val colour: Int, val bold: Boolean = false)

internal fun JSONObject.colour(key: String): Int = Color.parseColor(getString(key))

/** What the small widgets (`home_widget_small.xml`) and the tile of "Heute" draw, top to bottom; a part left out takes no room. */
internal class SmallBody(
  private val card: Int,
  private val dot: Int?,
  private val label: Line,
  private val title: Line? = null,
  private val titleLines: Int = 1,
  private val titleSize: Double = 16.0,
  private val value: Line? = null,
  private val line: Line? = null,
  private val note: Line? = null,
  private val message: Line? = null,
) : Body {
  override fun views(context: Context) = RemoteViews(context.packageName, R.layout.home_widget_small).also { fill(context, it) }

  fun fill(context: Context, views: RemoteViews) = with(views) {
    setInt(R.id.home_widget_card, "setColorFilter", card)
    if (dot == null) setViewVisibility(R.id.home_widget_dot, View.GONE) else setInt(R.id.home_widget_dot, "setColorFilter", dot)
    text(R.id.home_widget_label, label)
    // Never gone: it takes the room between the top and the rest.
    setTextViewText(R.id.home_widget_title, title?.text.orEmpty())
    title?.let { setTextColor(R.id.home_widget_title, it.colour) }
    setInt(R.id.home_widget_title, "setMaxLines", titleLines)
    // Android 7, which can't size the text to its room itself, takes the app's estimate.
    setTextViewTextSize(R.id.home_widget_title, TypedValue.COMPLEX_UNIT_DIP, titleSize.toFloat())
    serif(context, R.id.home_widget_value, value)
    text(R.id.home_widget_line, line)
    text(R.id.home_widget_note, note)
    text(R.id.home_widget_message, message)
  }

  private fun RemoteViews.text(id: Int, line: Line?) {
    setViewVisibility(id, if (line == null) View.GONE else View.VISIBLE)
    if (line == null) return
    val text = SpannableString(line.text)
    if (line.bold) text.setSpan(StyleSpan(Typeface.BOLD), 0, text.length, 0)
    setTextViewText(id, text)
    setTextColor(id, line.colour)
  }

  companion object {
    /** The widget's name and a sentence, where there is no entry to show. */
    fun message(title: String, text: String, colours: JSONObject, card: Int = colours.colour("card")): SmallBody {
      val muted = colours.colour("muted")
      return SmallBody(card, null, Line(title, muted), message = Line(text, muted))
    }

    /** Before the app wrote anything, its colours too. */
    fun unset(title: String, text: String, scheme: String): SmallBody {
      val dark = scheme == "dark"
      val grey = if (dark) Color.LTGRAY else Color.DKGRAY
      return SmallBody(if (dark) Color.BLACK else Color.WHITE, null, Line(title, grey), message = Line(text, grey))
    }
  }
}
