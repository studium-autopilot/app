package io.github.pdotwalt.studiumautopilot.homewidgets

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app's side of its home-screen widgets (`src/native/widgets.android.ts`): it hands over a week of entries, set for the sizes placed. */
class HomeWidgetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HomeWidgets")

    Function("sizes") {
      mapOf("next" to NextDateWidget(), "today" to TodayWidget(), "week" to WeekWidget()).mapValues { (_, widget) ->
        widget.placedSizes(context()).map { mapOf("width" to it.width, "height" to it.height) }
      }
    }

    Function("write") { widgets: String ->
      val context = context()
      Entries.write(context, widgets)
      val lock = listOf(LockNextWidget(), LockClassWidget())
      for (widget in listOf(NextDateWidget(), LearnWidget(), TodayWidget(), WeekWidget()) + lock) widget.redraw(context)
    }
  }

  private fun context() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
}
