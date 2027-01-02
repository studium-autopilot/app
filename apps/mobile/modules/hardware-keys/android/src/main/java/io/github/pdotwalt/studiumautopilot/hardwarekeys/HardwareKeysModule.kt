package io.github.pdotwalt.studiumautopilot.hardwarekeys

import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Tells JavaScript the keys it wants to take ([HardwareKeys]); which key does what is JavaScript's (`src/runtime/pageKeys.ts`). */
class HardwareKeysModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var holder: View? = null
  private var sheets: SheetEscape? = null

  override fun definition() = ModuleDefinition {
    Name("HardwareKeys")
    Events("onKey")

    OnCreate {
      HardwareKeys.hear = { sendEvent("onKey", it) }
    }

    Function("take") { keys: List<String> ->
      HardwareKeys.taken = keys.toSet()
      main.post {
        if (sheets == null) sheets = appContext.currentActivity?.let(::SheetEscape)
        holdFocus()
      }
    }

    OnActivityDestroys {
      holder = null
      sheets = null
    }

    OnDestroy {
      HardwareKeys.hear = null
      HardwareKeys.taken = emptySet()
    }
  }

  /**
   * After a touch Android spends the first Space on choosing a button to focus, and the second presses that button (ViewRootImpl,
   * leaving touch mode). So while nothing has the focus, an empty view does, and Space reaches the activity.
   */
  private fun holdFocus() {
    val activity = appContext.currentActivity ?: return
    if (holder != null || " " !in HardwareKeys.taken) return
    val content = activity.findViewById<ViewGroup>(android.R.id.content) ?: return
    val view = View(activity).apply {
      isFocusable = true
      isFocusableInTouchMode = true
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      defaultFocusHighlightEnabled = false
    }
    content.addView(view, ViewGroup.LayoutParams(1, 1))
    holder = view
    val hold = { if (" " in HardwareKeys.taken && activity.currentFocus == null) view.requestFocus() }
    view.viewTreeObserver.addOnGlobalFocusChangeListener(
      ViewTreeObserver.OnGlobalFocusChangeListener { _, now -> if (now == null) view.post { hold() } },
    )
    hold()
  }
}
