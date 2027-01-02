package io.github.pdotwalt.studiumautopilot.homewidgets

import org.json.JSONObject

/** "Lernen": today's open study time, the cards due and what is done (`LearnProps`, as `widgets/LearnWidget.tsx`). */
class LearnWidget : HomeWidget("learn", R.string.home_widget_learn, R.string.home_widget_learn_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String): Shown {
    val text = colours.colour("text")
    val learning = colours.colour("learning")
    fun line(key: String, colour: Int, bold: Boolean) = props.getString(key).takeIf { it.isNotEmpty() }?.let { Line(it, colour, bold) }
    return Shown(
      SmallBody(
        card = colours.colour("card"),
        dot = learning,
        label = Line(title, learning),
        value = Line(props.getString("value"), text),
        line = line("cards", text, bold = true),
        note = line("progress", colours.colour("muted"), bold = false),
      ),
      props.getString("route"),
    )
  }
}
