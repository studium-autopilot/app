package io.github.pdotwalt.studiumautopilot.hardwarekeys

import android.app.Activity
import android.content.Context
import android.view.KeyEvent
import android.widget.TextView
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityHandler

/** The keys JavaScript takes now, and where they go. */
internal object HardwareKeys {
  @Volatile var taken: Set<String> = emptySet()
  @Volatile var hear: ((Map<String, Any>) -> Unit)? = null
}

/**
 * Hears the keys no view used: a field keeps what is typed into it, and a dialog, menu or sheet of the system's is a window of its
 * own, whose keys never come here. A key nobody takes stays Android's.
 */
class HardwareKeysPackage : Package {
  override fun createReactActivityHandlers(activityContext: Context?): List<ReactActivityHandler> =
    listOf(object : ReactActivityHandler {
      override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        val hear = HardwareKeys.hear ?: return false
        val key = nameOf(keyCode, event ?: return false) ?: return false
        if (chord(key, event) !in HardwareKeys.taken) return false
        val field = (activityContext as? Activity)?.currentFocus?.takeIf { it.onCheckIsTextEditor() }
        hear(
          mapOf(
            "key" to key,
            "ctrlKey" to event.isCtrlPressed,
            "metaKey" to event.isMetaPressed,
            "altKey" to event.isAltPressed,
            "shiftKey" to event.isShiftPressed,
            "repeat" to (event.repeatCount > 0),
            "editing" to (field != null),
            "typed" to !(field as? TextView)?.text.isNullOrEmpty(),
            "dialog" to false,
          ),
        )
        return true
      }
    })

  /** As a page in the Windows app names it (`KeyboardEvent.key`), by the keyboard's own layout. */
  private fun nameOf(keyCode: Int, event: KeyEvent): String? = when (keyCode) {
    KeyEvent.KEYCODE_ESCAPE -> "Escape"
    KeyEvent.KEYCODE_DPAD_LEFT -> "ArrowLeft"
    KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "Enter"
    KeyEvent.KEYCODE_FORWARD_DEL -> "Delete"
    else -> event.getUnicodeChar(0).takeIf { it > 0 }?.toChar()?.toString()
  }

  private fun chord(key: String, event: KeyEvent): String = buildString {
    if (event.isCtrlPressed) append("Ctrl+")
    if (event.isAltPressed) append("Alt+")
    if (event.isMetaPressed) append("Meta+")
    if (event.isShiftPressed) append("Shift+")
    append(key)
  }
}
