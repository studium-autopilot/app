package io.github.pdotwalt.studiumautopilot.homewidgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.view.View
import android.widget.RemoteViews
import kotlin.math.ceil

/** As in the small iOS widget: 26 pt, on a line of 31. A narrower place shows the picture smaller. */
private const val SIZE_DP = 26f
private const val LINE_DP = 31f

private var typeface: Typeface? = null

/**
 * Fills [id], an image, with a widget's large line in the app's display serif. As a picture, because Android lets no launcher load
 * another app's fonts: a layout that names one shows the system's (Galaxy A14 with Android 15, 02.01.2027).
 */
internal fun RemoteViews.serif(context: Context, id: Int, line: Line?) {
  setViewVisibility(id, if (line == null) View.GONE else View.VISIBLE)
  if (line == null) return
  setImageViewBitmap(id, draw(context, line.text))
  setInt(id, "setColorFilter", line.colour)
  setContentDescription(id, line.text)
}

/** Its shape alone, without a colour: a quarter of the memory. */
private fun draw(context: Context, text: String): Bitmap {
  val metrics = context.resources.displayMetrics
  val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  paint.typeface = typeface ?: Typeface.createFromAsset(context.assets, "VollkornLF-Medium.ttf").also { typeface = it }
  paint.textSize = SIZE_DP * metrics.density
  val width = ceil(paint.measureText(text)).toInt().coerceAtLeast(1)
  val height = ceil(LINE_DP * metrics.density).toInt()
  val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ALPHA_8)
  bitmap.density = metrics.densityDpi
  Canvas(bitmap).drawText(text, 0f, (height - paint.ascent() - paint.descent()) / 2, paint)
  return bitmap
}
