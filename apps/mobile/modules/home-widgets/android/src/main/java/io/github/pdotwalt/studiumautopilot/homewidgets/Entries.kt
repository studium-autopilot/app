package io.github.pdotwalt.studiumautopilot.homewidgets

import android.content.Context
import android.util.AtomicFile
import android.util.SizeF
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException

/**
 * What the app wrote for the widgets (`widgets/androidWidgets.ts`): a week of finished German entries per widget. It lies in the
 * app's own folder that no backup takes, and the app writes it anew after every refresh, every change of dates and a sign-out.
 */
internal class Entries private constructor(private val root: JSONObject) {
  val outdated: String get() = root.optString("outdated")

  /** The colours of the light or the dark scheme. */
  fun colours(scheme: String): JSONObject = root.getJSONObject("colours").getJSONObject(scheme)

  /** The timeline of [widget] whose texts are set for the largest widget that fits into [size]; the smallest where none does. */
  fun timeline(widget: String, size: SizeF): Timeline? {
    val all = timelines(widget)
    return all.filter { it.width <= size.width && it.height <= size.height }.maxByOrNull { it.width * it.height }
      ?: all.minByOrNull { it.width * it.height }
  }

  /** When [widget] has to be drawn again, or null when the app has to write first. */
  fun nextChange(widget: String, now: Long): Long? = timelines(widget).mapNotNull { it.nextChange(now) }.minOrNull()

  private fun timelines(widget: String): List<Timeline> {
    val all = root.optJSONArray(widget) ?: return emptyList()
    return List(all.length()) { Timeline(all.getJSONObject(it)) }
  }

  companion object {
    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "home-widgets.json"))

    fun write(context: Context, json: String) {
      val file = file(context)
      val out = file.startWrite()
      try {
        out.write(json.toByteArray())
        file.finishWrite(out)
      } catch (error: IOException) {
        file.failWrite(out)
        throw error
      }
    }

    /** Null before the app wrote anything, and for a file it can't read: the widget then says that there is nothing yet. */
    fun read(context: Context): Entries? = try {
      Entries(JSONObject(String(file(context).readFully())))
    } catch (_: IOException) {
      null
    } catch (_: JSONException) {
      null
    }
  }
}

/** A clock the network corrects by less leaves the first entry right. */
private const val CLOCK_SLACK_MS = 10 * 60_000L

internal class Timeline(private val json: JSONObject) {
  val width: Double = json.getDouble("width")
  val height: Double = json.getDouble("height")
  private val until: Long = json.getLong("until")
  private val entries = json.getJSONArray("entries").let { all -> List(all.length()) { all.getJSONObject(it) } }

  /** The entry due at [now]; null once the entries have ended, and when the clock was set back to before the first was written. */
  fun at(now: Long): JSONObject? {
    val first = entries.firstOrNull() ?: return null
    if (now >= until || now < first.getLong("at") - CLOCK_SLACK_MS) return null
    return (entries.lastOrNull { it.getLong("at") <= now } ?: first).getJSONObject("props")
  }

  fun nextChange(now: Long): Long? = (entries.map { it.getLong("at") } + until).filter { it > now }.minOrNull()
}
