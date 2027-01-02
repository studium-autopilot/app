package io.github.pdotwalt.studiumautopilot.homewidgets

import org.json.JSONObject

/** "Nächste Frist": the next deadline, exam or interim test, tinted in its kind's colour (`NextProps`, as `widgets/NextDateWidget.tsx`). */
class NextDateWidget : HomeWidget("next", R.string.home_widget_next, R.string.home_widget_next_none) {
  override fun show(props: JSONObject, colours: JSONObject, title: String): Shown {
    val item = props.getJSONArray("items").optJSONObject(0)
      ?: return Shown(SmallBody.message(title, props.getString("empty"), colours), "/termine")
    val swatch = colours.getJSONObject("swatches").getJSONObject(item.getString("swatch"))
    val text = colours.colour("text")
    return Shown(
      SmallBody(
        card = swatch.colour("fill"),
        dot = swatch.colour("edge"),
        label = Line(item.getString("label"), swatch.colour("text")),
        title = Line(item.getString("title"), text),
        titleLines = item.getInt("titleLines"),
        titleSize = item.getDouble("titleSize"),
        value = Line(item.getString("day"), text),
        line = Line(item.getString("meta"), colours.colour("muted")),
        note = item.getString("note").takeIf { it.isNotEmpty() }?.let { Line(it, swatch.colour("text"), bold = true) },
      ),
      item.getString("route"),
    )
  }
}
