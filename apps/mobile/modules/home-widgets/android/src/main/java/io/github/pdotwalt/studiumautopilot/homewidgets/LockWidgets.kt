package io.github.pdotwalt.studiumautopilot.homewidgets

import org.json.JSONObject

/*
 * For the widgets page of Android's lock screen, what the iPhone's rectangular lock-screen widgets say: the app writes these
 * entries without any module's name (`widgets/androidWidgets.ts`). On the card colour alone, without the colour of an event's
 * kind, as iOS draws them in one colour. The third there, "Lernen", is the home screen's own: it names no module. Android asks for
 * the unlock before a tap opens the app.
 */

/** "Nächste Frist": kind and code or a central title, the days to go, the date. */
class LockNextWidget : HomeWidget("lockNext", R.string.home_widget_next, R.string.home_widget_next_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String): Shown {
    val item = props.getJSONArray("items").optJSONObject(0)
      ?: return Shown(SmallBody.message(title, props.getString("empty"), colours), "/termine")
    val body = lockBody(title, item.getString("head"), item.getString("countdown"), item.getString("stamp"), colours, item.getInt("headLines"))
    return Shown(body, item.getString("route"))
  }
}

/** "Nächste Veranstaltung": the session running now or the next one by its code, when, and the room. */
class LockClassWidget : HomeWidget("lockClass", R.string.home_widget_class, R.string.home_widget_class_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String): Shown {
    val item = props.getJSONArray("items").optJSONObject(0)
      ?: return Shown(SmallBody.message(title, props.getString("empty"), colours), "/")
    val room = listOf(item.getString("room"), if (item.getBoolean("changed")) "geändert" else "").filter { it.isNotEmpty() }
    return Shown(lockBody(title, item.getString("title"), item.getString("when"), room.joinToString(" · "), colours), "/")
  }
}

private fun lockBody(name: String, head: String, value: String, below: String, colours: JSONObject, headLines: Int = 1): SmallBody {
  val text = colours.colour("text")
  val muted = colours.colour("muted")
  return SmallBody(
    card = colours.colour("card"),
    dot = null,
    label = Line(name, muted),
    title = Line(head, text),
    titleLines = headLines,
    titleSize = 20.0,
    value = Line(value, text),
    line = below.takeIf { it.isNotEmpty() }?.let { Line(it, muted) },
  )
}
