package io.github.pdotwalt.studiumautopilot.hardwarekeys

import android.app.Activity
import android.view.View
import android.view.ViewGroup
import com.facebook.react.views.modal.ReactModalHostView
import java.util.Collections
import java.util.WeakHashMap

/**
 * Esc in the app's own sheets, prompts and menus (React Native's Modal, a dialog with a window of its own). Since Android 15 a
 * dialog closes itself as Esc goes down, and React Native asks JavaScript only as the key comes up: the sheet was gone, the page
 * still believed it open and kept its head covered. A dialog that may not close itself leaves the key to React Native, which
 * closes it as it does for Back.
 */
internal class SheetEscape(activity: Activity) {
  private val content = activity.findViewById<View>(android.R.id.content)
  // Weak: a closed sheet's window isn't kept.
  private val known = Collections.newSetFromMap(WeakHashMap<View, Boolean>())

  init {
    watch(content)
  }

  /** A dialog that opens takes the focus from the window before it: the page's, or another dialog's. */
  private fun watch(window: View) {
    if (!known.add(window)) return
    window.viewTreeObserver.addOnWindowFocusChangeListener { focused -> if (!focused) keepOpen(content) }
  }

  private fun keepOpen(view: View) {
    if (view is ReactModalHostView) {
      view.dialog?.let { dialog ->
        dialog.setCancelable(false)
        dialog.window?.decorView?.let(::watch)
      }
    }
    // A modal's children are its dialog's content, where the next modal can stand.
    if (view is ViewGroup) for (i in 0 until view.childCount) view.getChildAt(i)?.let(::keepOpen)
  }
}
